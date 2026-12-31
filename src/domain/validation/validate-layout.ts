import { isInsidePolygon } from "../floorplan/polygon";
import { LENGTH_EPSILON } from "../floorplan/tolerance";
import { buildWallShape, getNode, getWallFrame, wallPoint } from "../floorplan/wall-shape";
import { areColliding, areOverlapping, getFootprint, isWalkable, type Footprint } from "../placement/footprint";
import { measureClearances } from "../placement/clearance";
import { resolveItems } from "../placement/resolve-items";
import { rotateVec2 } from "../placement/rotation";
import type { FurnitureAsset } from "../schema/asset";
import type { Floorplan } from "../schema/floorplan";
import type { Layout } from "../schema/layout";
import type { PlacedItem } from "../schema/placed-item";

/** 문을 열고 드나드는 데 필요한 최소 깊이 */
const DOOR_CLEARANCE = 0.5;

/** 문이 열리는 자리와 문·통로 앞 */
export function getDoorZones(floorplan: Floorplan): { id: string; zone: Footprint; height: number }[] {
  return floorplan.walls.flatMap((wall) => {
    const shape = buildWallShape(floorplan, wall);
    return wall.openings.flatMap((opening) => {
      if (opening.type === "window") return [];
      const half = wall.thickness / 2;
      const leftDepth = half + (opening.type === "door" && opening.swing === "left" ? opening.width : DOOR_CLEARANCE);
      const rightDepth = half + (opening.type === "door" && opening.swing === "right" ? opening.width : DOOR_CLEARANCE);
      const end = opening.offset + opening.width;
      return [{
        id: opening.id,
        height: opening.height,
        zone: [
          wallPoint(shape, opening.offset, leftDepth), wallPoint(shape, end, leftDepth),
          wallPoint(shape, end, -rightDepth), wallPoint(shape, opening.offset, -rightDepth),
        ],
      }];
    });
  });
}

type AssetMap = Readonly<Record<string, FurnitureAsset>>;

/** 소품이 부모 상판 밖으로, 벽걸이가 지정한 벽 밖으로 나갔는지 본다 */
function isOffSupport(floorplan: Floorplan, all: readonly PlacedItem[], { assetId, mount, rotationDeg }: PlacedItem, assets: AssetMap): boolean {
  const size = assets[assetId]?.dimensions;
  if (!size || mount.type === "floor") return false;
  if (mount.type === "wall") {
    const wall = floorplan.walls.find(({ id }) => id === mount.wallId);
    if (!wall) return false;
    return mount.offset - size.w / 2 < -LENGTH_EPSILON
      || mount.offset + size.w / 2 > getWallFrame(floorplan, wall).length + LENGTH_EPSILON;
  }
  const top = assets[all.find(({ id }) => id === mount.itemId)?.assetId ?? ""]?.dimensions;
  if (!top) return false;
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].some(([sx = 1, sz = 1]) => {
    const [x, z] = rotateVec2([(sx * size.w) / 2, (sz * size.d) / 2], rotationDeg);
    return Math.abs(mount.at[0] + x) > top.w / 2 + LENGTH_EPSILON || Math.abs(mount.at[1] + z) > top.d / 2 + LENGTH_EPSILON;
  });
}

/** 배치의 참조, 충돌, 벽 관통, 문 막힘을 검사한다. 빈 배열이면 통과다 */
export function validateLayout(
  floorplan: Floorplan,
  layout: Layout,
  assets: AssetMap,
): string[] {
  const all = [...floorplan.fixtures, ...layout.items];
  const issues: string[] = [];
  const has = (id: string): boolean => layout.items.some((item) => item.id === id);

  all.forEach((item, i) => {
    const { mount } = item;
    if (all.findIndex((other) => other.id === item.id) !== i) issues.push(`id가 중복됩니다: ${item.id}`);
    if (!assets[item.assetId]) issues.push(`없는 에셋입니다: ${item.id} → ${item.assetId}`);
    if (mount.type === "wall" && !floorplan.walls.some((wall) => wall.id === mount.wallId)) issues.push(`없는 벽입니다: ${item.id}`);
    if (mount.type === "surface" && all.find((other) => other.id === mount.itemId)?.mount.type !== "floor") {
      issues.push(`바닥 가구 위에만 올릴 수 있습니다: ${item.id}`);
    }
  });
  [...layout.labels, ...layout.placements].filter(({ itemId }) => !has(itemId))
    .forEach(({ itemId }) => issues.push(`라벨이나 배치 표가 없는 가구를 가리킵니다: ${itemId}`));
  layout.clearances.filter(({ betweenItemIds }) => !betweenItemIds.every((id) => all.some((item) => item.id === id)))
    .forEach(({ label }) => issues.push(`치수 배지가 없는 가구를 가리킵니다: ${label}`));
  if (issues.length > 0) return issues;

  all.filter((item) => isOffSupport(floorplan, all, item, assets))
    .forEach(({ id }) => issues.push(`가구가 받침을 벗어납니다: ${id}`));

  const items = resolveItems(floorplan, all, assets);
  items.forEach((a, i) => items.slice(i + 1).forEach((b) => {
    if (areColliding(a, b)) issues.push(`가구가 겹칩니다: ${a.id}, ${b.id}`);
  }));

  const obstacles = items.filter((item) => !isWalkable(item)).map((item) => ({ id: item.id, footprint: getFootprint(item) }));
  for (const { label, from, to, distance } of measureClearances(items, layout.clearances)) {
    if (distance <= LENGTH_EPSILON) {
      issues.push(`치수 배지를 잴 간격이 없습니다: ${label}`);
      continue;
    }
    obstacles.filter(({ footprint }) => areOverlapping(footprint, [from, to]))
      .forEach(({ id }) => issues.push(`치수 배지 사이를 가구가 막습니다: ${label} → ${id}`));
  }

  const rooms = floorplan.rooms.map((room) => room.boundary.map((id) => getNode(floorplan, id)));
  const prisms = floorplan.walls.flatMap((wall) => buildWallShape(floorplan, wall).prisms);
  const doors = getDoorZones(floorplan);
  for (const item of items) {
    const footprint = getFootprint(item);
    const top = item.elevation + item.asset.dimensions.h;
    if (!rooms.some((room) => footprint.every((corner) => isInsidePolygon(corner, room)))) issues.push(`가구가 방을 벗어납니다: ${item.id}`);
    if (prisms.some(({ quad, y0, y1 }) => y0 < top - LENGTH_EPSILON && y1 > item.elevation + LENGTH_EPSILON && areOverlapping(footprint, quad))) {
      issues.push(`가구가 벽을 뚫습니다: ${item.id}`);
    }
    if (top > floorplan.ceilingHeight) issues.push(`가구가 천장보다 높습니다: ${item.id}`);
    if (isWalkable(item)) continue;
    doors.filter(({ zone, height }) => item.elevation < height - LENGTH_EPSILON && areOverlapping(footprint, zone)).forEach(({ id }) => issues.push(`가구가 문을 막습니다: ${item.id} → ${id}`));
  }
  return issues;
}

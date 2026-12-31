import { isInsidePolygon } from "../floorplan/polygon";
import { buildWallShape, getNode, getWallFrame, wallPoint } from "../floorplan/wall-shape";
import { areColliding, areOverlapping, type Footprint, getFootprint, isWalkable } from "../placement/footprint";
import { type ResolvedItem, resolveItems } from "../placement/resolve-items";
import { rotateVec2 } from "../placement/rotation";
import type { FurnitureAsset } from "../schema/asset";
import type { Vec2 } from "../schema/common";
import type { Floorplan } from "../schema/floorplan";
import { type Layout, LayoutSchema } from "../schema/layout";
import type { PlacedItem } from "../schema/placed-item";
import { getDoorZones } from "../validation/validate-layout";
import type { Group, Recipe } from "./recipes";

type AssetMap = Readonly<Record<string, FurnitureAsset>>;

const STEP = 0.1;
/** 벽에 붙인 가구가 벽을 뚫지 않게 띄우는 거리 */
const WALL_GAP = 0.02;
/** 커튼과 창문을 여닫을 자리 */
const WINDOW_GAP = 0.15;
/** 사람이 지나가는 데 필요한 폭의 절반 */
const WALK_RADIUS = 0.3;
/** 목표 지점에서 이만큼 가까이 서면 닿은 것으로 본다 */
const REACH = 0.25;
/** 이보다 높이 걸린 가구 밑으로는 지나다닌다 */
const WALKER_HEIGHT = 1.8;
const KITCHEN_FRONT = 0.6;
/** 이보다 높은 가구는 창문 앞에 두지 않는다 */
const MAX_WINDOW_ITEM_HEIGHT = 1.1;
/** 앞 묶음이 좋은 자리를 먼저 차지해 뒤가 막히는 일을 줄이려고 여러 안을 끝까지 비교한다 */
const BEAM_WIDTH = 36;
const CANDIDATES_PER_VARIANT = 14;
/** 비슷한 자리만 비교하면 다음 가구가 들어갈 자리를 놓치므로 후보끼리 이만큼 떨어뜨린다 */
const CANDIDATE_SPACING = 0.35;
/** 밀면 비켜나므로 길을 막지 않는다 */
const MOVABLE_SHAPES: readonly FurnitureAsset["shape"][] = ["chair", "stool", "cat"];
const ON_RUG_SHAPES: readonly FurnitureAsset["shape"][] = [...MOVABLE_SHAPES, "pouf"];

type Pose = { at: Vec2; rotationDeg: number; isCorner: boolean };
type Candidate = { variantIndex: number; pose: Pose; placed: PlacedItem[]; items: ResolvedItem[]; access: Vec2[]; score: number };
type State = Omit<Candidate, "access" | "variantIndex" | "pose"> & { missing: string[]; reachableArea: number; accessGroups: Vec2[][]; grid: WalkGrid };
/** 칸의 중심에 사람이 설 수 있으면 1 */
type WalkGrid = { cells: Uint8Array; columns: number; rows: number };

const distance = (a: Vec2, b: Vec2): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
const center = (points: readonly Vec2[]): Vec2 =>
  [points.reduce((sum, [x]) => sum + x, 0) / points.length, points.reduce((sum, [, z]) => sum + z, 0) / points.length];

function distanceToEdge([x, z]: Vec2, [ax, az]: Vec2, [bx, bz]: Vec2): number {
  const [dx, dz] = [bx - ax, bz - az];
  const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
}
const distanceToOutline = (point: Vec2, outline: Footprint): number =>
  Math.min(...outline.map((from, i) => distanceToEdge(point, from, outline[(i + 1) % outline.length] ?? from)));

function describeRoom(floorplan: Floorplan, assets: AssetMap) {
  const main = floorplan.rooms[0];
  if (!main) throw new Error("방이 없습니다");
  const boundary = main.boundary.map((id) => getNode(floorplan, id));
  const walls = main.boundary.map((from, i) => {
    const to = main.boundary[(i + 1) % main.boundary.length];
    const wall = floorplan.walls.find((other) => (other.from === from && other.to === to) || (other.from === to && other.to === from));
    if (!wall) throw new Error(`방 경계에 벽이 없습니다: ${from}`);
    return wall;
  });
  const wallQuads = floorplan.walls.flatMap((wall) => buildWallShape(floorplan, { ...wall, openings: [] }).prisms.map(({ quad }) => quad));
  const fixtures = resolveItems(floorplan, floorplan.fixtures, assets);
  const doors = getDoorZones(floorplan);

  const windowWall = floorplan.walls.find((wall) => wall.openings.some(({ type }) => type === "window"));
  const window = windowWall?.openings.find(({ type }) => type === "window");
  const entranceWall = floorplan.walls.find((wall) => wall.openings.some(({ id }) => id === "entrance-door"));
  const entrance = entranceWall?.openings.find(({ id }) => id === "entrance-door");
  const counter = fixtures.find(({ id }) => id === "kitchen-counter");
  const fridge = fixtures.find(({ id }) => id === "fridge");
  if (!windowWall || !window || !entranceWall || !entrance || !counter || !fridge) throw new Error("창문, 현관, 주방이 모두 있어야 합니다");
  const windowFrame = getWallFrame(floorplan, windowWall);
  const entranceFrame = getWallFrame(floorplan, entranceWall);
  const kitchenFront = 0.355 + 0.55 / 2;
  const middleOfWindow = window.offset + window.width / 2;

  return {
    boundary, walls, wallQuads, fixtures, doors, windowWall, windowOffset: middleOfWindow,
    windowZone: [
      wallPoint(windowFrame, window.offset, 0), wallPoint(windowFrame, window.offset + window.width, 0),
      wallPoint(windowFrame, window.offset + window.width, -0.5), wallPoint(windowFrame, window.offset, -0.5),
    ] satisfies Footprint,
    kitchenZone: [
      [counter.at[0] - 0.65, 0], [fridge.at[0] + 0.28, 0], [fridge.at[0] + 0.28, kitchenFront + KITCHEN_FRONT], [counter.at[0] - 0.65, kitchenFront + KITCHEN_FRONT],
    ] satisfies Footprint,
    landmarks: { window: wallPoint(windowFrame, middleOfWindow, -0.5), kitchen: counter.at, door: wallPoint(entranceFrame, entrance.offset + entrance.width / 2, -0.5) },
    entry: wallPoint(entranceFrame, entrance.offset + entrance.width / 2, -0.45),
    mustReach: [
      [counter.at[0], kitchenFront + 0.4], [fridge.at[0], kitchenFront + 0.4],
      ...doors.filter(({ id }) => id === "bath-door").map(({ zone }) => {
        const [x] = center(zone);
        return [x, Math.max(...zone.map(([, z]) => z)) - 0.1] satisfies Vec2;
      }),
    ] satisfies Vec2[],
  };
}
type RoomFacts = ReturnType<typeof describeRoom>;

/** 벽을 따라 미끄러지며 설 수 있는 자리. 양쪽 모서리에 꼭 붙는 자리를 포함한다 */
function listWallPoses(room: RoomFacts, extent: { left: number; right: number }): Pose[] {
  return room.boundary.flatMap((start, i) => {
    const count = room.boundary.length;
    const end = room.boundary[(i + 1) % count] ?? start;
    const half = (index: number): number => (room.walls[(index + count) % count]?.thickness ?? 0) / 2 + WALL_GAP;
    const length = distance(start, end);
    const dir: Vec2 = [(end[0] - start[0]) / length, (end[1] - start[1]) / length];
    // 경계가 시계방향이라 진행 방향의 오른쪽이 방 안쪽이다. 묶음의 +X는 진행 방향의 반대다
    const inward: Vec2 = [-dir[1], dir[0]];
    const rotationDeg = (Math.atan2(inward[0], inward[1]) * 180) / Math.PI;
    const isForward = rotateVec2([1, 0], rotationDeg)[0] * dir[0] + rotateVec2([1, 0], rotationDeg)[1] * dir[1] > 0;
    const [before, after] = isForward ? [extent.left, extent.right] : [extent.right, extent.left];
    // 튀어나온 모서리(욕실)에서는 옆 벽이 가로막지 않아 끝까지 붙일 수 있다
    const isBlocked = (index: number): boolean => {
      const at = (offset: number): Vec2 => room.boundary[(index + offset + count) % count] ?? start;
      const [a, b, c] = [at(-1), at(0), at(1)];
      return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) > 0;
    };
    const first = (isBlocked(i) ? half(i - 1) : 0) + before;
    const last = length - (isBlocked(i + 1) ? half(i + 1) : 0) - after;
    if (last < first) return [];
    const isWindowWall = room.walls[i] === room.windowWall;
    const alongs = [first, last, ...(isWindowWall ? [distance(start, end) - room.windowOffset, room.windowOffset] : [])];
    for (let along = Math.ceil(first / STEP) * STEP; along < last; along += STEP) alongs.push(along);
    return alongs.filter((along) => along >= first && along <= last).flatMap((along) =>
      (isWindowWall ? [half(i), half(i) + WINDOW_GAP] : [half(i)]).map((gap) => ({
        at: [start[0] + dir[0] * along + inward[0] * gap, start[1] + dir[1] * along + inward[1] * gap] satisfies Vec2,
        rotationDeg,
        isCorner: along === first || along === last,
      })));
  });
}

function listFreePoses(room: RoomFacts): Pose[] {
  const xs = room.boundary.map(([x]) => x);
  const zs = room.boundary.map(([, z]) => z);
  const poses: Pose[] = [];
  for (let x = Math.min(...xs) + STEP; x < Math.max(...xs); x += STEP * 1.5) {
    for (let z = Math.min(...zs) + STEP; z < Math.max(...zs); z += STEP * 1.5) {
      for (const rotationDeg of [0, 90]) poses.push({ at: [x, z], rotationDeg, isCorner: false });
    }
  }
  return poses;
}

/** 새로 놓은 가구 둘레만 다시 막는다 */
function blockCells(grid: WalkGrid, items: readonly ResolvedItem[]): WalkGrid {
  const cells = grid.cells.slice();
  for (const item of items) {
    if (isWalkable(item) || item.elevation >= WALKER_HEIGHT || MOVABLE_SHAPES.includes(item.asset.shape)) continue;
    const outline = getFootprint(item);
    const range = (axis: 0 | 1, limit: number): [number, number] => {
      const values = outline.map((corner) => corner[axis]);
      return [Math.max(0, Math.floor((Math.min(...values) - WALK_RADIUS) / STEP)), Math.min(limit - 1, Math.ceil((Math.max(...values) + WALK_RADIUS) / STEP))];
    };
    const [i0, i1] = range(0, grid.columns);
    const [k0, k1] = range(1, grid.rows);
    for (let k = k0; k <= k1; k += 1) {
      for (let i = i0; i <= i1; i += 1) {
        const index = k * grid.columns + i;
        const point: Vec2 = [i * STEP, k * STEP];
        if (cells[index] && (isInsidePolygon(point, outline) || distanceToOutline(point, outline) < WALK_RADIUS)) cells[index] = 0;
      }
    }
  }
  return { ...grid, cells };
}

function createWalkGrid(room: RoomFacts): WalkGrid {
  const columns = Math.ceil(Math.max(...room.boundary.map(([x]) => x)) / STEP) + 1;
  const rows = Math.ceil(Math.max(...room.boundary.map(([, z]) => z)) / STEP) + 1;
  const cells = Uint8Array.from({ length: columns * rows }, (_, index) => {
    const point: Vec2 = [(index % columns) * STEP, Math.floor(index / columns) * STEP];
    return isInsidePolygon(point, room.boundary)
      && room.wallQuads.every((quad) => !isInsidePolygon(point, quad) && distanceToOutline(point, quad) >= WALK_RADIUS) ? 1 : 0;
  });
  return blockCells({ cells, columns, rows }, room.fixtures);
}

/** 현관에서 걸어 닿는 칸만 남긴다 */
function walk({ cells, columns }: WalkGrid, entry: Vec2): { reached: Uint8Array; count: number } {
  const reached = new Uint8Array(cells.length);
  const stack = [Math.round(entry[1] / STEP) * columns + Math.round(entry[0] / STEP)];
  let count = 0;
  for (let index = stack.pop(); index !== undefined; index = stack.pop()) {
    if (!cells[index] || reached[index]) continue;
    reached[index] = 1;
    count += 1;
    // 가장자리 칸은 벽 안이라 늘 막혀 있어 줄을 넘어가지 않는다
    stack.push(index + 1, index - 1, index + columns, index - columns);
  }
  return { reached, count };
}

function canReach(reached: Uint8Array, { columns, rows }: WalkGrid, [x, z]: Vec2): boolean {
  for (let k = Math.max(0, Math.ceil((z - REACH) / STEP)); k <= Math.min(rows - 1, (z + REACH) / STEP); k += 1) {
    for (let i = Math.max(0, Math.ceil((x - REACH) / STEP)); i <= Math.min(columns - 1, (x + REACH) / STEP); i += 1) {
      if (reached[k * columns + i] && Math.hypot(i * STEP - x, k * STEP - z) <= REACH) return true;
    }
  }
  return false;
}

/** 빈 방에서 이 묶음을 놓을 수 있는 자리를 점수순으로 늘어놓는다 */
function listCandidates(floorplan: Floorplan, assets: AssetMap, room: RoomFacts, group: Group): Candidate[] {
  const candidates: Candidate[] = [];
  group.variants.forEach((variant, variantIndex) => {
    const isMounted = group.anchor === "north-wall" || group.anchor === "window";
    const floorItems = variant.filter((item) => !item.on);
    const xs = floorItems.flatMap(({ at, assetId, rotationDeg = 0 }) => {
      const size = assets[assetId]?.dimensions;
      if (!size) throw new Error(`없는 에셋입니다: ${assetId}`);
      const halfWidth = rotationDeg % 180 === 0 ? size.w / 2 : size.d / 2;
      return size.h <= 0.03 ? [] : [at[0] - halfWidth, at[0] + halfWidth];
    });
    const mountedOffsets = (): number[] => {
      if (group.anchor === "window") return [room.windowOffset];
      const north = floorplan.walls.find(({ id }) => id === "north-main");
      const length = north ? getWallFrame(floorplan, north).length : 0;
      return Array.from({ length: Math.floor(length / STEP) }, (_, i) => i * STEP);
    };
    const poses: Pose[] = isMounted
      ? mountedOffsets().map((offset) => ({ at: [offset, 0], rotationDeg: 0, isCorner: false }))
      : group.anchor === "free" ? listFreePoses(room) : listWallPoses(room, { left: -Math.min(...xs), right: Math.max(...xs) });

    for (const pose of poses) {
      const placed = variant.map(({ id, assetId, at, rotationDeg = 0, on }): PlacedItem => {
        if (on) return { id, assetId, mount: { type: "surface", itemId: on, at }, rotationDeg };
        if (isMounted) {
          return {
            id, assetId, rotationDeg,
            mount: { type: "wall", wallId: group.anchor === "window" ? room.windowWall.id : "north-main", offset: pose.at[0] + at[0], height: at[1], side: "right" },
          };
        }
        const [dx, dz] = rotateVec2(at, pose.rotationDeg);
        const round = (value: number): number => Math.round(value * 1000) / 1000;
        return { id, assetId, mount: { type: "floor", at: [round(pose.at[0] + dx), round(pose.at[1] + dz)] }, rotationDeg: Math.round(pose.rotationDeg) + rotationDeg };
      });
      if (placed.some(({ mount }) => mount.type === "wall" && mount.offset < 0.5)) continue;
      const items = resolveItems(floorplan, placed, assets);
      if (!fitsRoom(room, items)) continue;
      const spot = center(items.filter((item) => !isWalkable(item) || items.length === 1).map(({ at }) => at));
      const pulled = Object.entries(group.pull ?? {}).reduce((sum, [name, weight]) => sum + weight * distance(spot, room.landmarks[name as keyof RoomFacts["landmarks"]]), 0);
      candidates.push({
        variantIndex, pose, placed, items,
        access: (group.access ?? []).map((point) => {
          const [dx, dz] = rotateVec2(point, pose.rotationDeg);
          return [pose.at[0] + dx, pose.at[1] + dz];
        }),
        score: (pose.isCorner ? group.cornerBonus ?? 0 : 0) - pulled - variantIndex * 3,
      });
    }
  });
  return candidates.sort((a, b) => b.score - a.score);
}

function fitsRoom(room: RoomFacts, items: readonly ResolvedItem[]): boolean {
  return items.every((item) => {
    const footprint = getFootprint(item);
    if (!footprint.every((corner) => isInsidePolygon(corner, room.boundary))) return false;
    if (room.wallQuads.some((quad) => areOverlapping(footprint, quad))) return false;
    if (item.wallId !== undefined || isWalkable(item)) return true;
    if (room.doors.some(({ zone }) => areOverlapping(footprint, zone)) || areOverlapping(footprint, room.kitchenZone)) return false;
    return item.elevation > 0 || item.asset.dimensions.h <= MAX_WINDOW_ITEM_HEIGHT || !areOverlapping(footprint, room.windowZone);
  }) && areApart(items, room.fixtures);
}

const getRadius = ({ asset }: ResolvedItem): number => Math.hypot(asset.dimensions.w, asset.dimensions.d) / 2;

function areApart(items: readonly ResolvedItem[], others: readonly ResolvedItem[]): boolean {
  return items.every((item) => others.every((other) => {
    // 외접원이 떨어져 있으면 비싼 외곽 비교를 건너뛴다
    if (distance(item.at, other.at) > getRadius(item) + getRadius(other)) return true;
    if (isWalkable(item) === isWalkable(other)) return isWalkable(item) ? !areOverlapping(getFootprint(item), getFootprint(other)) : !areColliding(item, other);
    // 충돌 검사는 러그를 건너뛰므로 다른 묶음의 가구가 러그를 덮는 일을 따로 막는다
    const top = isWalkable(item) ? other : item;
    return top.elevation > 0 || ON_RUG_SHAPES.includes(top.asset.shape) || !areOverlapping(getFootprint(item), getFootprint(other));
  }));
}

export type Arrangement = { layout: Layout; missingAssetIds: string[] };

/** 레시피의 가구 묶음을 중요한 것부터 놓는다. 같은 입력에는 항상 같은 배치를 만든다 */
export function arrangeFurniture(floorplan: Floorplan, presetId: string, recipe: Recipe, assets: AssetMap): Arrangement {
  const room = describeRoom(floorplan, assets);
  let states: State[] = [{ placed: [], items: [], score: 0, missing: [], reachableArea: 0, accessGroups: [], grid: createWalkGrid(room) }];

  for (const group of recipe.groups) {
    const ids = group.variants[0]?.map(({ id }) => id) ?? [];
    const candidates = listCandidates(floorplan, assets, room, group);
    const next = states.flatMap((state): State[] => {
      const isAlreadyPlaced = ids.every((id) => state.placed.some((item) => item.id === id));
      if (group.needsFreeArea !== undefined && state.reachableArea < group.needsFreeArea) return [state];
      const skipped: State = isAlreadyPlaced || group.needsFreeArea !== undefined ? state : { ...state, score: state.score - group.importance, missing: [...state.missing, ...ids] };
      const accepted: State[] = [];
      const tried: Candidate[] = [];
      for (const candidate of candidates) {
        // 넉넉한 구성만 남으면 뒤에 올 침대가 들어갈 자리를 비교하지 못한다
        const alike = tried.filter(({ variantIndex }) => variantIndex === candidate.variantIndex);
        if (alike.length >= CANDIDATES_PER_VARIANT) continue;
        if (alike.some(({ pose }) => pose.rotationDeg === candidate.pose.rotationDeg && distance(pose.at, candidate.pose.at) < CANDIDATE_SPACING)) continue;
        if (candidate.placed.some(({ id }) => state.placed.some((item) => item.id === id)) || !areApart(candidate.items, state.items)) continue;
        const grid = blockCells(state.grid, candidate.items);
        const { reached, count } = walk(grid, room.entry);
        const accessGroups = candidate.access.length > 0 ? [...state.accessGroups, candidate.access] : state.accessGroups;
        if (!room.mustReach.every((goal) => canReach(reached, grid, goal))) continue;
        if (!accessGroups.every((goals) => goals.some((goal) => canReach(reached, grid, goal)))) continue;
        const reachableArea = count * STEP * STEP;
        tried.push(candidate);
        accepted.push({
          placed: [...state.placed, ...candidate.placed], items: [...state.items, ...candidate.items], grid, accessGroups, reachableArea,
          score: state.score - state.reachableArea + candidate.score + reachableArea + (group.needsFreeArea === undefined ? 0 : group.importance),
          missing: [...state.missing, ...ids.filter((id) => ![...state.placed, ...candidate.placed].some((item) => item.id === id))],
        });
      }
      return [...accepted, skipped];
    });
    states = next.sort((a, b) => b.score - a.score).slice(0, BEAM_WIDTH);
  }

  const [best] = states;
  if (!best) throw new Error("배치를 만들지 못했습니다");
  const has = (itemId: string): boolean => best.placed.some(({ id }) => id === itemId);
  return {
    missingAssetIds: recipe.groups.flatMap(({ variants }) => variants[0] ?? [])
      .filter(({ id }) => best.missing.includes(id) && !has(id)).map(({ assetId }) => assetId),
    layout: LayoutSchema.parse({
      schemaVersion: 1, floorplanId: floorplan.id, presetId, items: best.placed,
      labels: recipe.labels.filter(({ itemId }) => has(itemId)),
      placements: recipe.placements.filter(({ itemId }) => has(itemId)).map(({ itemId, name }) => ({ itemId, name, location: describeSpot(room, best.items, itemId) })),
      clearances: [],
    }),
  };
}

function describeSpot(room: RoomFacts, items: readonly ResolvedItem[], itemId: string): string {
  const item = items.find(({ id }) => id === itemId);
  if (!item) return "";
  const near = (Object.entries(room.landmarks) as [keyof RoomFacts["landmarks"], Vec2][])
    .map(([name, at]) => ({ name, gap: distance(at, item.at) })).sort((a, b) => a.gap - b.gap)[0];
  if (!near || near.gap > 1.8) return "안쪽 벽";
  return { window: "창가", kitchen: "주방 옆", door: "현관 옆" }[near.name];
}

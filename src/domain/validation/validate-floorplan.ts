import { isInsidePolygon, signedArea } from "../floorplan/polygon";
import { LENGTH_EPSILON, nearlyEqual } from "../floorplan/tolerance";
import { buildWallShape, getNode, getWallFrame, type WallFrame } from "../floorplan/wall-shape";
import type { Vec2 } from "../schema/common";
import type { Floorplan } from "../schema/floorplan";

const AREA_TOLERANCE_SQM = 0.05;

function findDuplicates(ids: readonly string[]): string[] {
  return ids.filter((id, i) => ids.indexOf(id) !== i);
}

/** 두 직교 벽이 공유 노드가 아닌 곳에서 만나거나 겹치는지 본다 */
function isCrossing(a: WallFrame, b: WallFrame): boolean {
  const range = (frame: WallFrame, axis: 0 | 1): [number, number] => {
    const end = frame.start[axis] + frame.dir[axis] * frame.length;
    return [Math.min(frame.start[axis], end), Math.max(frame.start[axis], end)];
  };
  const overlap = ([a0, a1]: [number, number], [b0, b1]: [number, number]): number => Math.min(a1, b1) - Math.max(a0, b0);
  const x = overlap(range(a, 0), range(b, 0));
  const z = overlap(range(a, 1), range(b, 1));
  if (x < -LENGTH_EPSILON || z < -LENGTH_EPSILON) return false;
  const shared = [a.wall.from, a.wall.to].filter((id) => id === b.wall.from || id === b.wall.to).length;
  // 노드를 하나 공유하면 그 점에서만 만나야 한다
  return shared === 1 ? x > LENGTH_EPSILON || z > LENGTH_EPSILON : true;
}

/** 모든 꼭짓점 좌표로 나눈 칸의 중심이 두 방에 속하면 면적이 겹친 것이다. 직교 도면에서만 성립한다 */
function hasOverlappingRooms(polygons: readonly Vec2[][]): boolean {
  const toMidpoints = (values: number[]): number[] => {
    const sorted = [...new Set(values)].sort((a, b) => a - b);
    return sorted.slice(1).map((value, i) => (value + (sorted[i] ?? value)) / 2);
  };
  const xs = toMidpoints(polygons.flat().map(([x]) => x));
  const zs = toMidpoints(polygons.flat().map(([, z]) => z));
  return xs.some((x) => zs.some((z) => polygons.filter((polygon) => isInsidePolygon([x, z], polygon)).length > 1));
}

/** 양 끝 마이터가 벽 길이보다 길면 면이 뒤집힌다 */
function isMiterInverted(floorplan: Floorplan, frame: WallFrame): boolean {
  const [prism] = buildWallShape(floorplan, { ...frame.wall, openings: [] }).prisms;
  if (!prism) return true;
  const [startLeft, endLeft, endRight, startRight] = prism.quad;
  const along = (from: Vec2, to: Vec2): number => (to[0] - from[0]) * frame.dir[0] + (to[1] - from[1]) * frame.dir[1];
  return along(startLeft, endLeft) <= LENGTH_EPSILON || along(startRight, endRight) <= LENGTH_EPSILON;
}

/** 도면 위상 계약(docs/02 X-1)을 검사한다. 빈 배열이면 통과다 */
export function validateFloorplan(floorplan: Floorplan): string[] {
  const { walls, rooms, nodes, cutawayWallIds, ceilingHeight } = floorplan;
  const issues: string[] = [];

  const missingNodes = [...walls.flatMap((wall) => [wall.from, wall.to]), ...rooms.flatMap((room) => room.boundary)]
    .filter((id) => !nodes[id]);
  if (missingNodes.length > 0) return [`없는 노드를 참조합니다: ${missingNodes.join(", ")}`];

  const ids = [...walls.map((wall) => wall.id), ...rooms.map((room) => room.id), ...walls.flatMap((wall) => wall.openings.map((o) => o.id))];
  findDuplicates(ids).forEach((id) => issues.push(`id가 중복됩니다: ${id}`));
  cutawayWallIds.filter((id) => !walls.some((wall) => wall.id === id))
    .forEach((id) => issues.push(`cutaway 대상 벽이 없습니다: ${id}`));

  const isDegenerate = (from: string, to: string): boolean => {
    const [ax, az] = getNode(floorplan, from);
    const [bx, bz] = getNode(floorplan, to);
    return nearlyEqual(ax, bx) === nearlyEqual(az, bz);
  };
  const badWalls = walls.filter((wall) => isDegenerate(wall.from, wall.to));
  if (badWalls.length > 0) return [...issues, ...badWalls.map((wall) => `벽은 길이가 있고 X/Z축에 평행해야 합니다: ${wall.id}`)];

  const frames = walls.map((wall) => getWallFrame(floorplan, wall));
  frames.forEach((a, i) => frames.slice(i + 1).forEach((b) => {
    if (isCrossing(a, b)) issues.push(`벽은 공유 노드에서만 만나야 합니다: ${a.wall.id}, ${b.wall.id}`);
    const isCollinear = nearlyEqual(Math.abs(a.dir[0]), Math.abs(b.dir[0]));
    const isConnected = [a.wall.from, a.wall.to].some((id) => id === b.wall.from || id === b.wall.to);
    if (isCollinear && isConnected && !nearlyEqual(a.wall.thickness, b.wall.thickness)) {
      issues.push(`일직선으로 이어진 벽은 두께가 같아야 합니다: ${a.wall.id}, ${b.wall.id}`);
    }
  }));

  frames.filter((frame) => isMiterInverted(floorplan, frame))
    .forEach(({ wall }) => issues.push(`벽이 접합부 두께보다 짧습니다: ${wall.id}`));

  const roomCount = new Map<string, number>();
  for (const room of rooms) {
    if (signedArea(room.boundary.map((id) => getNode(floorplan, id))) <= 0) {
      issues.push(`방 경계는 시계방향이어야 합니다: ${room.id}`);
    }
    findDuplicates(room.boundary).forEach((id) => issues.push(`방 경계가 같은 노드를 두 번 지납니다: ${room.id} ${id}`));
    room.boundary.forEach((from, i) => {
      const to = room.boundary[(i + 1) % room.boundary.length];
      const matched = walls.filter((wall) => (wall.from === from && wall.to === to) || (wall.from === to && wall.to === from));
      if (matched.length !== 1) issues.push(`방 경계 구간에 벽이 정확히 하나 있어야 합니다: ${room.id} ${from}-${to}`);
      matched.forEach((wall) => roomCount.set(wall.id, (roomCount.get(wall.id) ?? 0) + 1));
    });
  }
  if (hasOverlappingRooms(rooms.map((room) => room.boundary.map((id) => getNode(floorplan, id))))) {
    issues.push("방끼리 면적이 겹칩니다");
  }
  walls.forEach((wall) => {
    const count = roomCount.get(wall.id) ?? 0;
    if (count < 1 || count > 2) issues.push(`벽은 방 1~2개에 접해야 합니다: ${wall.id}`);
  });

  for (const frame of frames) {
    const { wall, length } = frame;
    const clearanceAt = (nodeId: string): number => Math.max(0, ...frames
      .filter((other) => other !== frame && (other.wall.from === nodeId || other.wall.to === nodeId))
      .filter((other) => nearlyEqual(other.dir[0] * frame.dir[0] + other.dir[1] * frame.dir[1], 0))
      .map((other) => other.wall.thickness / 2));
    let previousEnd = clearanceAt(wall.from);
    for (const opening of [...wall.openings].sort((a, b) => a.offset - b.offset)) {
      if (opening.offset <= previousEnd + LENGTH_EPSILON) issues.push(`개구부가 접합부나 다른 개구부에 닿습니다: ${opening.id}`);
      previousEnd = opening.offset + opening.width;
      const top = opening.height + (opening.type === "window" ? opening.sillHeight : 0);
      if (top >= ceilingHeight - LENGTH_EPSILON) issues.push(`개구부가 천장에 닿습니다: ${opening.id}`);
    }
    if (wall.openings.length > 0 && previousEnd >= length - clearanceAt(wall.to) - LENGTH_EPSILON) {
      issues.push(`개구부가 벽 끝 접합부를 침범합니다: ${wall.id}`);
    }
  }

  const area = rooms.reduce((sum, room) => sum + signedArea(room.boundary.map((id): Vec2 => getNode(floorplan, id))), 0);
  if (Math.abs(area - floorplan.nominalAreaSqm) > AREA_TOLERANCE_SQM) {
    issues.push(`표기 면적이 도면과 다릅니다: ${floorplan.nominalAreaSqm} / ${area.toFixed(2)}`);
  }
  return issues;
}

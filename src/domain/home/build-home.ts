import { signedArea } from "../floorplan/polygon";
import type { Vec2 } from "../schema/common";
import type { Floorplan, Opening, Wall } from "../schema/floorplan";
import type { HomeDraft } from "../schema/home-draft";

/** 일직선으로 이어진 벽은 두께가 같아야 해서 바깥벽과 안쪽 벽을 구분하지 않는다 */
export const HOME_WALL_THICKNESS = 0.15;
const DOOR_HEIGHT = 2.05;
const WINDOW = { height: 1.3, sillHeight: 0.9 };

const distance = (a: Vec2, b: Vec2): number => Math.hypot(b[0] - a[0], b[1] - a[1]);
const edgesOf = (corners: readonly Vec2[]): [Vec2, Vec2][] => corners.map((corner, i) => [corner, corners[(i + 1) % corners.length] ?? corner]);
export const isOnLine = (point: Vec2, [a, b]: readonly [Vec2, Vec2]): boolean => {
  const cross = (b[0] - a[0]) * (point[1] - a[1]) - (b[1] - a[1]) * (point[0] - a[0]);
  const along = (b[0] - a[0]) * (point[0] - a[0]) + (b[1] - a[1]) * (point[1] - a[1]);
  return cross === 0 && along >= 0 && along <= distance(a, b) ** 2;
};
const roundCm = (value: number): number => Math.round(value * 100) / 100;
const nodeIdOf = ([x, z]: Vec2): string => `n-${x}-${z}`.replaceAll(".", "p");

export type DraftWall = { id: string; from: Vec2; to: Vec2; roomIds: string[] };

/** 방마다 겹쳐 그은 변을 모든 꼭짓점에서 잘라 벽 하나씩으로 만든다 */
export function splitWalls(draft: HomeDraft): DraftWall[] {
  const corners = draft.rooms.flatMap((room) => room.corners);
  const walls = new Map<string, DraftWall>();
  for (const { roomId, edge } of draft.rooms.flatMap(({ id, corners: own }) => edgesOf(own).map((line) => ({ roomId: id, edge: line })))) {
    const stops = [...new Map(corners.filter((corner) => isOnLine(corner, edge)).map((corner) => [nodeIdOf(corner), corner])).values()]
      .sort((a, b) => distance(edge[0], a) - distance(edge[0], b));
    stops.slice(1).forEach((to, i) => {
      const from = stops[i] ?? to;
      const key = [nodeIdOf(from), nodeIdOf(to)].sort().join("_");
      const wall = walls.get(key);
      if (wall) wall.roomIds.push(roomId);
      else walls.set(key, { id: `wall-${walls.size + 1}`, from, to, roomIds: [roomId] });
    });
  }
  return [...walls.values()];
}

/** 1단위가 scale 미터일 때의 면적을 a·scale² + b·scale + c로 나타낸다 */
function getAreaTerms(draft: HomeDraft, basis: HomeDraft["areaBasis"]): { a: number; b: number; c: number } {
  const counted = draft.rooms.filter((room) => !room.isBalcony);
  const isCounted = (roomId: string): boolean => counted.some(({ id }) => id === roomId);
  const outerLength = splitWalls(draft).filter(({ roomIds }) => roomIds.filter(isCounted).length === 1).reduce((sum, { from, to }) => sum + distance(from, to), 0);
  return {
    a: counted.reduce((sum, room) => sum + signedArea(room.corners), 0) - (draft.extensionArea ?? 0),
    b: (outerLength * HOME_WALL_THICKNESS / 2) * (basis === "outer" ? 1 : -1),
    c: HOME_WALL_THICKNESS ** 2,
  };
}

export function getAreaSqm(draft: HomeDraft, scale: number, basis = draft.areaBasis): number {
  const { a, b, c } = getAreaTerms(draft, basis);
  return a * scale * scale + b * scale + c;
}

/**
 * 그림의 1단위가 몇 미터인지 면적으로 구한다. 벽 두께는 그림 크기와 무관하므로
 * (중심선 면적) ± (바깥 둘레 × 두께의 절반) + 모서리 = 면적 이라는 이차방정식을 푼다.
 */
export function getScale(draft: HomeDraft): number {
  const { a, b, c: corner } = getAreaTerms(draft, draft.areaBasis);
  const c = corner - draft.areaSqm;
  return (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a);
}

/** 도면에서 읽은 초안을 미터 단위 도면으로 바꾼다. 결과는 validateFloorplan으로 검사해야 한다 */
export function buildHome(draft: HomeDraft): Floorplan {
  const edges = splitWalls(draft);
  const scale = getScale(draft);
  const toMeters = ([x, z]: Vec2): Vec2 => [roundCm(x * scale), roundCm(z * scale)];

  const walls = edges.map(({ id, from, to }): Wall => ({ id, from: nodeIdOf(from), to: nodeIdOf(to), thickness: HOME_WALL_THICKNESS, openings: [] }));
  for (const line of draft.openings) {
    const index = edges.findIndex(({ from, to }) => isOnLine(line.from, [from, to]) && isOnLine(line.to, [from, to]));
    const edge = edges[index];
    if (!edge) throw new Error(`벽 하나 위에 있지 않은 개구부입니다: ${line.id}`);
    const start = toMeters(edge.from);
    const [a, b] = [distance(start, toMeters(line.from)), distance(start, toMeters(line.to))];
    const isForward = a < b;
    const base = { id: line.id, offset: Math.min(a, b), width: Math.abs(b - a) };
    const opening = ((): Opening => {
      switch (line.type) {
        case "window": return { ...base, ...WINDOW, type: "window" };
        case "passage": return { ...base, type: "passage", height: DOOR_HEIGHT };
        case "door": return {
          ...base, type: "door", height: DOOR_HEIGHT,
          hinge: isForward ? "start" : "end",
          swing: isForward ? line.swing : line.swing === "left" ? "right" : "left",
        };
      }
    })();
    walls[index]?.openings.push(opening);
  }

  // 다른 방의 꼭짓점이 변 위에 있으면 경계도 그 점에서 나눠야 벽과 하나씩 맞는다
  const corners = [...new Map(draft.rooms.flatMap((room) => room.corners).map((corner) => [nodeIdOf(corner), corner])).values()];
  const rooms = draft.rooms.map(({ id, name, floorMaterial, corners: own }) => ({
    id, name, floorMaterial,
    boundary: edgesOf(own).flatMap((edge) => corners
      .filter((corner) => isOnLine(corner, edge) && nodeIdOf(corner) !== nodeIdOf(edge[1]))
      .sort((a, b) => distance(edge[0], a) - distance(edge[0], b))
      .map(nodeIdOf)),
  }));
  return {
    schemaVersion: 1, id: draft.id, name: draft.name, ceilingHeight: draft.ceilingHeight,
    nominalAreaSqm: roundCm(draft.rooms.reduce((sum, room) => sum + signedArea(room.corners.map(toMeters)), 0)),
    nodes: Object.fromEntries(corners.map((corner) => [nodeIdOf(corner), toMeters(corner)])),
    walls, rooms, fixtures: [],
    // 벽을 낮게 잘라 보여 주므로 숨길 벽이 없다
    cutawayWallIds: [],
  };
}

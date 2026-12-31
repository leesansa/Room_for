import { isInsidePolygon, signedArea } from "../floorplan/polygon";
import type { Vec2 } from "../schema/common";
import type { HomeDraft } from "../schema/home-draft";
import type { PlanReading } from "../schema/plan-reading";
import { getScale, HOME_WALL_THICKNESS, splitWalls } from "./build-home";
import { type DraftOpening, isAlongX, isValidHome } from "./edit-home";

/** 집 길이의 이 비율 안에서 어긋난 선은 같은 벽으로 본다. 12 m 집에서 약 18 cm */
const SAME_LINE_RATIO = 0.015;
/** 문이나 창문이 벽에서 이만큼까지 떨어져 읽혀도 그 벽에 붙인다 */
const NEAR_WALL_RATIO = 0.03;
const MIN_OPENING_M = 0.4;
const CORNER_GAP_M = HOME_WALL_THICKNESS / 2 + 0.01;
/** 잘못 읽은 결과가 지나치게 커서 계산이 끝나지 않는 일을 막는다 */
const LIMITS = { rooms: 40, corners: 40, openings: 100 };
/** 집의 이 비율보다 넓은 확장 발코니는 잘못 읽은 것으로 본다 */
const MAX_EXTENSION_RATIO = 0.3;
const NAME_LENGTH = 12;
const TILE_KINDS = new Set(["kitchen", "bathroom", "entrance", "balcony", "utility"]);

export type RepairedHome = {
  draft: HomeDraft;
  /** 다른 방과 겹치거나 모양이 되지 않아 뺀 방 이름 */
  droppedRooms: string[];
  /** 붙일 벽을 찾지 못해 뺀 문과 창문 수 */
  droppedOpenings: number;
};

/** 0~1000 좌표를 그림의 가로세로 비율에 맞춘다. 맞추지 않으면 집이 정사각형 그림에 맞게 찌그러진다 */
export function toImageScale(reading: PlanReading, image: { width: number; height: number }): PlanReading {
  const scale = ({ x, y }: { x: number; y: number }) => ({ x: (x * image.width) / 1000, y: (y * image.height) / 1000 });
  return {
    ...reading,
    rooms: reading.rooms.map((room) => ({ ...room, corners: room.corners.map(scale) })),
    balconyExtensions: reading.balconyExtensions.map(({ from, to }) => ({ from: scale(from), to: scale(to) })),
    openings: reading.openings.map((opening) => ({
      ...opening, from: scale(opening.from), to: scale(opening.to), opensToward: opening.opensToward && scale(opening.opensToward),
    })),
  };
}

/** 가까운 값끼리 묶어 평균으로 바꾼다. 오름차순 */
function clusterLines(values: readonly number[], tolerance: number): number[] {
  const groups: number[][] = [];
  for (const value of [...values].sort((a, b) => a - b)) {
    const group = groups.at(-1);
    if (group && value - (group[0] ?? value) <= tolerance) group.push(value);
    else groups.push([value]);
  }
  return groups.map((group) => group.reduce((sum, value) => sum + value, 0) / group.length);
}

const nearest = (lines: readonly number[], value: number): number =>
  lines.reduce((best, line) => (Math.abs(line - value) < Math.abs(best - value) ? line : best), lines[0] ?? value);

/** 비스듬한 변은 꺾인 두 변으로 바꾼다 */
const toRightAngles = (corners: readonly Vec2[]): Vec2[] => corners.flatMap((corner, i): Vec2[] => {
  const next = corners[(i + 1) % corners.length] ?? corner;
  return corner[0] === next[0] || corner[1] === next[1] ? [corner] : [corner, [next[0], corner[1]]];
});

type Cell = readonly [number, number];
const keyOf = ([a, b]: readonly [number, number]): string => `${a},${b}`;

/** 이어진 칸 가운데 가장 큰 덩어리 */
function findLargestPiece(cells: readonly Cell[]): Cell[] {
  const rest = new Map(cells.map((cell) => [keyOf(cell), cell]));
  let largest: Cell[] = [];
  for (const cell of cells) {
    if (!rest.delete(keyOf(cell))) continue;
    const piece = [cell];
    // 배열은 도는 중에 더한 칸도 이어서 돈다
    for (const [i, j] of piece) {
      for (const beside of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]] as const) {
        if (rest.delete(keyOf(beside))) piece.push(beside);
      }
    }
    if (piece.length > largest.length) largest = piece;
  }
  return largest;
}

/** 칸 덩어리의 둘레를 시계방향으로 돈다. 가운데가 뚫렸거나 모서리로만 이어진 모양이면 null */
function traceOutline(cells: readonly Cell[], xs: readonly number[], zs: readonly number[]): Vec2[] | null {
  const edges = new Map<string, { from: Cell; to: Cell }>();
  for (const [i, j] of cells) {
    const loop: Cell[] = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
    loop.forEach((from, k) => {
      const to = loop[(k + 1) % 4] ?? from;
      // 옆 칸과 맞닿은 변은 방향이 반대라 서로 지워진다
      if (!edges.delete(`${keyOf(to)}>${keyOf(from)}`)) edges.set(`${keyOf(from)}>${keyOf(to)}`, { from, to });
    });
  }
  const next = new Map([...edges.values()].map(({ from, to }) => [keyOf(from), to]));
  const [first] = edges.values();
  if (!first || next.size !== edges.size) return null;
  const outline: Cell[] = [];
  for (let at: Cell | undefined = first.from; at && outline.length <= edges.size; at = next.get(keyOf(at))) {
    if (outline.length > 0 && keyOf(at) === keyOf(first.from)) break;
    outline.push(at);
  }
  if (outline.length !== edges.size) return null;
  return outline
    .filter((corner, i) => {
      const before = outline.at(i - 1) ?? corner;
      const after = outline[(i + 1) % outline.length] ?? corner;
      return !(before[0] === after[0] || before[1] === after[1]);
    })
    .map(([i, j]): Vec2 => [xs[i] ?? 0, zs[j] ?? 0]);
}

/** 읽은 문이나 창문을 가장 가까운 벽 위로 옮긴다 */
function placeOnWall(draft: HomeDraft, read: PlanReading["openings"][number], id: string, reach: number): DraftOpening | null {
  const gap = CORNER_GAP_M / getScale(draft);
  const [dx, dy] = [Math.abs(read.to.x - read.from.x), Math.abs(read.to.y - read.from.y)];
  // 열린 문짝을 따라 대각선으로 읽은 문은 한쪽 끝만 벽에 닿아 있다. 어느 방향의 벽인지 알 수 없어 둘 다 찾는다
  const isDiagonal = Math.min(dx, dy) > Math.max(dx, dy) / 2;

  const [best] = splitWalls(draft).filter((wall) => isDiagonal || isAlongX(wall) === dx >= dy).map((wall) => {
    const isHorizontal = isAlongX(wall);
    const [along, side] = isHorizontal ? [0, 1] as const : [1, 0] as const;
    const [from, to, ...across] = isHorizontal ? [read.from.x, read.to.x, read.from.y, read.to.y] : [read.from.y, read.to.y, read.from.x, read.to.x];
    const low = Math.max(Math.min(from, to), Math.min(wall.from[along], wall.to[along]) + gap);
    const high = Math.min(Math.max(from, to), Math.max(wall.from[along], wall.to[along]) - gap);
    const line = wall.from[side];
    const away = isDiagonal ? Math.min(...across.map((value) => Math.abs(line - value))) : Math.abs(line - (across[0] + across[1]) / 2);
    const at = (value: number): Vec2 => (isHorizontal ? [value, line] : [line, value]);
    return { low, high, away, ends: from <= to ? [at(low), at(high)] as const : [at(high), at(low)] as const };
  }).filter(({ low, high, away }) => away <= reach && (high - low) * getScale(draft) >= MIN_OPENING_M)
    .sort((a, b) => (b.high - b.low - b.away) - (a.high - a.low - a.away));
  if (!best) return null;

  const [start, end] = best.ends;
  if (read.type !== "door") return { id, type: read.type, from: start, to: end };
  // 진행 방향의 왼쪽 법선은 [dz, -dx]
  const toward = read.opensToward;
  const leftness = toward ? (toward.x - start[0]) * (end[1] - start[1]) - (toward.y - start[1]) * (end[0] - start[0]) : 1;
  return { id, type: "door", from: start, to: end, swing: leftness >= 0 ? "left" : "right" };
}

/** 발코니가 아닌 방 안에 있는 확장 자리의 넓이 */
function getExtensionArea(reading: PlanReading, rooms: HomeDraft["rooms"]): number {
  const indoor = rooms.filter((room) => !room.isBalcony);
  const area = reading.balconyExtensions.slice(0, LIMITS.rooms)
    .filter(({ from, to }) => indoor.some(({ corners }) => isInsidePolygon([(from.x + to.x) / 2, (from.y + to.y) / 2], corners)))
    .reduce((sum, { from, to }) => sum + Math.abs((to.x - from.x) * (to.y - from.y)), 0);
  return area <= indoor.reduce((sum, { corners }) => sum + signedArea(corners), 0) * MAX_EXTENSION_RATIO ? area : 0;
}

/**
 * 어긋나게 읽힌 방들을 같은 벽을 나눠 쓰는 올바른 집으로 바꾼다.
 * 모든 벽선으로 바닥을 칸칸이 나누고 칸마다 방을 하나만 정하므로 겹침과 틈이 남지 않는다.
 * 집을 만들 수 없으면 null
 */
export function repairReading(reading: PlanReading, home: Pick<HomeDraft, "id" | "name" | "areaSqm" | "areaBasis">): RepairedHome | null {
  const read = reading.rooms.slice(0, LIMITS.rooms).map((room, i) => ({
    ...room,
    name: room.name.trim().slice(0, NAME_LENGTH) || `방 ${i + 1}`,
    corners: room.corners.slice(0, LIMITS.corners).map(({ x, y }): Vec2 => [x, y]),
  }));
  const points = read.flatMap(({ corners }) => corners);
  if (points.length === 0) return null;
  const spanOf = (axis: 0 | 1): number => {
    const values = points.map((point) => point[axis]);
    return Math.max(...values) - Math.min(...values);
  };
  const extent = Math.max(spanOf(0), spanOf(1));
  const [xs, zs] = ([0, 1] as const).map((axis) => clusterLines(points.map((point) => point[axis]), extent * SAME_LINE_RATIO));
  if (!xs || !zs) return null;

  const shapes = read.map((room) => {
    const corners = toRightAngles(room.corners.map(([x, z]): Vec2 => [nearest(xs, x), nearest(zs, z)]));
    return { ...room, corners, area: Math.abs(signedArea(corners)) };
  });
  const cells = shapes.map((): Cell[] => []);
  for (let i = 0; i + 1 < xs.length; i += 1) {
    for (let j = 0; j + 1 < zs.length; j += 1) {
      const center: Vec2 = [((xs[i] ?? 0) + (xs[i + 1] ?? 0)) / 2, ((zs[j] ?? 0) + (zs[j + 1] ?? 0)) / 2];
      // 큰 방 안에 작은 방을 겹쳐 읽는 일이 많아 작은 방을 남긴다
      const [owner] = shapes.map(({ corners, area }, index) => ({ corners, area, index }))
        .filter(({ corners }) => isInsidePolygon(center, corners)).sort((a, b) => a.area - b.area);
      if (owner) cells[owner.index]?.push([i, j]);
    }
  }

  const droppedRooms: string[] = [];
  const rooms: HomeDraft["rooms"] = [];
  shapes.forEach(({ name, kind }, i) => {
    const corners = traceOutline(findLargestPiece(cells[i] ?? []), xs, zs);
    if (!corners) return droppedRooms.push(name);
    return rooms.push({
      id: `room-${i + 1}`, name, kind, corners,
      floorMaterial: TILE_KINDS.has(kind) ? "tile" : "oak",
      ...(kind === "balcony" ? { isBalcony: true as const } : {}),
    });
  });
  if (rooms.every((room) => room.isBalcony)) return null;

  const extensionArea = getExtensionArea(reading, rooms);
  let draft: HomeDraft = { ...home, ...(extensionArea > 0 ? { extensionArea } : {}), ceilingHeight: 2.4, rooms, openings: [] };
  if (!isValidHome(draft)) return null;
  let droppedOpenings = 0;
  reading.openings.slice(0, LIMITS.openings).forEach((opening, i) => {
    const placed = placeOnWall(draft, opening, `${opening.type}-${i + 1}`, extent * NEAR_WALL_RATIO);
    const next = placed && { ...draft, openings: [...draft.openings, placed] };
    if (next && isValidHome(next)) draft = next;
    else droppedOpenings += 1;
  });
  return { draft, droppedRooms, droppedOpenings };
}

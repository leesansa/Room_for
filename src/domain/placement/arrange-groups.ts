import { isInsidePolygon } from "../floorplan/polygon";
import type { FurnitureAsset } from "../schema/asset";
import type { Vec2 } from "../schema/common";
import type { Floorplan } from "../schema/floorplan";
import type { PlacedItem } from "../schema/placed-item";
import { areColliding, areOverlapping, type Footprint, getFootprint, isWalkable } from "./footprint";
import { type ResolvedItem, resolveItems } from "./resolve-items";
import { rotateVec2 } from "./rotation";

type AssetMap = Readonly<Record<string, FurnitureAsset>>;

export type Landmark = "window" | "kitchen" | "door";

/** 묶음 안의 가구. 기준점은 벽에 닿는 뒷면 가운데이고 +Z가 방 안쪽이다 */
export type GroupItem = {
  id: string;
  assetId: string;
  at: Vec2;
  rotationDeg?: number;
  /** 올려놓을 가구. 이때 at은 그 가구의 로컬 좌표다 */
  on?: string;
  /** 맞은편 벽에 붙여 마주 보게 놓는다. 이때 at의 깊이는 그 벽에서 잰다 */
  isAcross?: true;
};

type GroupBase = {
  /** 넉넉한 구성부터 적는다. 자리가 없으면 뒤의 구성을 쓴다 */
  variants: readonly (readonly GroupItem[])[];
  /** 1 m 멀어질 때마다 깎는 점수. 음수면 멀수록 좋다 */
  pull?: Partial<Record<Landmark, number>>;
  cornerBonus?: number;
  /** 벽의 가운데에서 1 m 벗어날 때마다 깎는 점수 */
  centering?: number;
  /** 남동쪽에서 들여다보는 카메라에 정면이 보일 때 더하는 점수 */
  frontBonus?: number;
  /** 창문 앞을 가릴 때 깎는 점수 */
  windowPenalty?: number;
  /** 걸어 다닐 바닥(m²)이 이만큼 남았을 때만 더하는 가구. 넓은 방이 휑하지 않게 한다 */
  needsFreeArea?: number;
  /** 놓지 못했을 때 깎는 점수. 클수록 먼저 지킨다 */
  importance: number;
  /** 이 가운데 한 곳은 현관에서 걸어갈 수 있어야 한다 */
  access?: readonly Vec2[];
};

export type Group = GroupBase & (
  | { anchor: "wall" | "free" }
  /** 북쪽 벽이나 창문 앞에 거는 가구. at은 [벽을 따라가는 거리, 바닥에서의 높이] */
  | { anchor: "north-wall" | "window" }
);

/** 가구를 놓을 방 하나. 좌표는 모두 도면의 미터 좌표다 */
export type RoomFacts = {
  floorplan: Floorplan;
  /** 시계방향 꼭짓점. 일직선 위의 점은 빼야 벽 하나가 끊기지 않는다 */
  boundary: readonly Vec2[];
  /** 경계의 변마다 벽 두께와, 창문 가운데에 맞춰 볼 자리(변의 시작에서 잰 거리) */
  wallThicknesses: readonly number[];
  windowStops: readonly (readonly number[])[];
  /** 문과 창문을 메운 벽 */
  wallQuads: readonly Footprint[];
  fixtures: readonly ResolvedItem[];
  /** 비워 둘 바닥 */
  keepClear: readonly Footprint[];
  windowZones: readonly Footprint[];
  landmarks: Partial<Record<Landmark, Vec2>>;
  mounts?: Record<"north-wall" | "window", { wallId: string; offsets: readonly number[] }>;
  entry: Vec2;
  mustReach: readonly Vec2[];
};

export const STEP = 0.1;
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

/** 마주 보는 벽까지의 거리가 이 안이어야 소파와 TV를 함께 둔다 */
const ACROSS_RANGE = [2.6, 5.5] as const;

type Pose = { at: Vec2; rotationDeg: number; isCorner: boolean; /** 벽의 가운데에서 벗어난 거리 */ offCenter: number };
type Candidate = { variantIndex: number; pose: Pose; placed: PlacedItem[]; items: ResolvedItem[]; access: Vec2[]; score: number };
type State = Omit<Candidate, "access" | "variantIndex" | "pose"> & { missing: string[]; reachableArea: number; accessGroups: Vec2[][]; grid: WalkGrid };
/** 칸의 중심에 사람이 설 수 있으면 1 */
type WalkGrid = { cells: Uint8Array; columns: number; rows: number; origin: Vec2 };

export const distance = (a: Vec2, b: Vec2): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const center = (points: readonly Vec2[]): Vec2 =>
  [points.reduce((sum, [x]) => sum + x, 0) / points.length, points.reduce((sum, [, z]) => sum + z, 0) / points.length];

function distanceToEdge([x, z]: Vec2, [ax, az]: Vec2, [bx, bz]: Vec2): number {
  const [dx, dz] = [bx - ax, bz - az];
  const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
}
const distanceToOutline = (point: Vec2, outline: Footprint): number =>
  Math.min(...outline.map((from, i) => distanceToEdge(point, from, outline[(i + 1) % outline.length] ?? from)));

/** 벽에 붙은 자리에서 맞은편 벽면까지의 거리 */
function getDepth(room: RoomFacts, { at, rotationDeg }: Pose): number {
  const [dx, dz] = rotateVec2([0, 1], rotationDeg);
  const hits = room.boundary.flatMap((from, i) => {
    const to = room.boundary[(i + 1) % room.boundary.length] ?? from;
    const [ex, ez] = [to[0] - from[0], to[1] - from[1]];
    const cross = dx * ez - dz * ex;
    if (Math.abs(cross) < 1e-9) return [];
    const [px, pz] = [from[0] - at[0], from[1] - at[1]];
    const along = (px * ez - pz * ex) / cross;
    const t = (px * dz - pz * dx) / cross;
    return along > 0 && t >= 0 && t <= 1 ? [along - (room.wallThicknesses[i] ?? 0) / 2 - WALL_GAP] : [];
  });
  return Math.min(...hits);
}

/** 벽을 따라 미끄러지며 설 수 있는 자리. 양쪽 모서리에 꼭 붙는 자리를 포함한다 */
function listWallPoses(room: RoomFacts, extent: { left: number; right: number }): Pose[] {
  return room.boundary.flatMap((start, i) => {
    const count = room.boundary.length;
    const end = room.boundary[(i + 1) % count] ?? start;
    const half = (index: number): number => (room.wallThicknesses[(index + count) % count] ?? 0) / 2 + WALL_GAP;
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
    const windowStops = room.windowStops[i] ?? [];
    const alongs = [first, last, ...windowStops];
    for (let along = Math.ceil(first / STEP) * STEP; along < last; along += STEP) alongs.push(along);
    return alongs.filter((along) => along >= first && along <= last).flatMap((along) =>
      (windowStops.length > 0 ? [half(i), half(i) + WINDOW_GAP] : [half(i)]).map((gap) => ({
        at: [start[0] + dir[0] * along + inward[0] * gap, start[1] + dir[1] * along + inward[1] * gap] satisfies Vec2,
        rotationDeg,
        isCorner: along === first || along === last,
        offCenter: Math.abs(along - (first + last) / 2),
      })));
  });
}

function listFreePoses(room: RoomFacts): Pose[] {
  const xs = room.boundary.map(([x]) => x);
  const zs = room.boundary.map(([, z]) => z);
  const poses: Pose[] = [];
  for (let x = Math.min(...xs) + STEP; x < Math.max(...xs); x += STEP * 1.5) {
    for (let z = Math.min(...zs) + STEP; z < Math.max(...zs); z += STEP * 1.5) {
      for (const rotationDeg of [0, 90]) poses.push({ at: [x, z], rotationDeg, isCorner: false, offCenter: 0 });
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
      const toCell = (value: number): number => (value - grid.origin[axis]) / STEP;
      return [Math.max(0, Math.floor(toCell(Math.min(...values) - WALK_RADIUS))), Math.min(limit - 1, Math.ceil(toCell(Math.max(...values) + WALK_RADIUS)))];
    };
    const [i0, i1] = range(0, grid.columns);
    const [k0, k1] = range(1, grid.rows);
    for (let k = k0; k <= k1; k += 1) {
      for (let i = i0; i <= i1; i += 1) {
        const index = k * grid.columns + i;
        const point: Vec2 = [grid.origin[0] + i * STEP, grid.origin[1] + k * STEP];
        if (cells[index] && (isInsidePolygon(point, outline) || distanceToOutline(point, outline) < WALK_RADIUS)) cells[index] = 0;
      }
    }
  }
  return { ...grid, cells };
}

function createWalkGrid(room: RoomFacts): WalkGrid {
  const xs = room.boundary.map(([x]) => x);
  const zs = room.boundary.map(([, z]) => z);
  const origin: Vec2 = [Math.min(...xs), Math.min(...zs)];
  const columns = Math.ceil((Math.max(...xs) - origin[0]) / STEP) + 1;
  const rows = Math.ceil((Math.max(...zs) - origin[1]) / STEP) + 1;
  const cells = Uint8Array.from({ length: columns * rows }, (_, index) => {
    const point: Vec2 = [origin[0] + (index % columns) * STEP, origin[1] + Math.floor(index / columns) * STEP];
    return isInsidePolygon(point, room.boundary)
      && room.wallQuads.every((quad) => !isInsidePolygon(point, quad) && distanceToOutline(point, quad) >= WALK_RADIUS) ? 1 : 0;
  });
  return blockCells({ cells, columns, rows, origin }, room.fixtures);
}

/** 현관에서 걸어 닿는 칸만 남긴다 */
function walk({ cells, columns, origin }: WalkGrid, entry: Vec2): { reached: Uint8Array; count: number } {
  const reached = new Uint8Array(cells.length);
  const stack = [Math.round((entry[1] - origin[1]) / STEP) * columns + Math.round((entry[0] - origin[0]) / STEP)];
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

function canReach(reached: Uint8Array, { columns, rows, origin }: WalkGrid, goal: Vec2): boolean {
  const [x, z] = [goal[0] - origin[0], goal[1] - origin[1]];
  for (let k = Math.max(0, Math.ceil((z - REACH) / STEP)); k <= Math.min(rows - 1, (z + REACH) / STEP); k += 1) {
    for (let i = Math.max(0, Math.ceil((x - REACH) / STEP)); i <= Math.min(columns - 1, (x + REACH) / STEP); i += 1) {
      if (reached[k * columns + i] && Math.hypot(i * STEP - x, k * STEP - z) <= REACH) return true;
    }
  }
  return false;
}

/** 빈 방에서 이 묶음을 놓을 수 있는 자리를 점수순으로 늘어놓는다 */
function listCandidates(room: RoomFacts, assets: AssetMap, group: Group): Candidate[] {
  const candidates: Candidate[] = [];
  group.variants.forEach((variant, variantIndex) => {
    const mount = group.anchor === "north-wall" || group.anchor === "window" ? room.mounts?.[group.anchor] : undefined;
    const floorItems = variant.filter((item) => !item.on);
    const xs = floorItems.flatMap(({ at, assetId, rotationDeg = 0 }) => {
      const size = assets[assetId]?.dimensions;
      if (!size) throw new Error(`없는 에셋입니다: ${assetId}`);
      const halfWidth = rotationDeg % 180 === 0 ? size.w / 2 : size.d / 2;
      return size.h <= 0.03 ? [] : [at[0] - halfWidth, at[0] + halfWidth];
    });
    const poses: Pose[] = mount
      ? mount.offsets.map((offset) => ({ at: [offset, 0], rotationDeg: 0, isCorner: false, offCenter: 0 }))
      : group.anchor === "free" ? listFreePoses(room) : listWallPoses(room, { left: -Math.min(...xs), right: Math.max(...xs) });

    for (const pose of poses) {
      const depth = variant.some(({ isAcross }) => isAcross) ? getDepth(room, pose) : 0;
      if (variant.some(({ isAcross }) => isAcross) && (depth < ACROSS_RANGE[0] || depth > ACROSS_RANGE[1])) continue;
      const placed = variant.map(({ id, assetId, at: own, rotationDeg: ownDeg = 0, on, isAcross }): PlacedItem => {
        const at: Vec2 = isAcross ? [-own[0], depth - own[1]] : own;
        const rotationDeg = isAcross ? ownDeg + 180 : ownDeg;
        if (on) return { id, assetId, mount: { type: "surface", itemId: on, at }, rotationDeg };
        if (mount) {
          return {
            id, assetId, rotationDeg,
            mount: { type: "wall", wallId: mount.wallId, offset: pose.at[0] + at[0], height: at[1], side: "right" },
          };
        }
        const [dx, dz] = rotateVec2(at, pose.rotationDeg);
        const round = (value: number): number => Math.round(value * 1000) / 1000;
        return { id, assetId, mount: { type: "floor", at: [round(pose.at[0] + dx), round(pose.at[1] + dz)] }, rotationDeg: Math.round(pose.rotationDeg) + rotationDeg };
      });
      if (placed.some(({ mount }) => mount.type === "wall" && mount.offset < 0.5)) continue;
      const items = resolveItems(room.floorplan, placed, assets);
      if (!fitsRoom(room, items)) continue;
      const spot = center(items.filter((item) => !isWalkable(item) || items.length === 1).map(({ at }) => at));
      const pulled = Object.entries(group.pull ?? {}).reduce((sum, [name, weight]) => {
        const landmark = room.landmarks[name as Landmark];
        return landmark ? sum + weight * distance(spot, landmark) : sum;
      }, 0);
      const [frontX, frontZ] = rotateVec2([0, 1], pose.rotationDeg);
      const blocksWindow = group.windowPenalty !== undefined && items.some((item) => !isWalkable(item) && room.windowZones.some((zone) => areOverlapping(getFootprint(item), zone)));
      candidates.push({
        variantIndex, pose, placed, items,
        access: (group.access ?? []).map((point) => {
          const [dx, dz] = rotateVec2(point, pose.rotationDeg);
          return [pose.at[0] + dx, pose.at[1] + dz];
        }),
        score: (pose.isCorner ? group.cornerBonus ?? 0 : 0) - pulled - variantIndex * 3 - pose.offCenter * (group.centering ?? 0) - (blocksWindow ? group.windowPenalty ?? 0 : 0)
          + (frontX + frontZ > 0 ? group.frontBonus ?? 0 : 0),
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
    if (room.keepClear.some((zone) => areOverlapping(footprint, zone))) return false;
    return item.elevation > 0 || item.asset.dimensions.h <= MAX_WINDOW_ITEM_HEIGHT || !room.windowZones.some((zone) => areOverlapping(footprint, zone));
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

/** 가구 묶음을 중요한 것부터 놓는다. 같은 입력에는 항상 같은 배치를 만든다 */
export function arrangeGroups(room: RoomFacts, groups: readonly Group[], assets: AssetMap): { placed: PlacedItem[]; items: ResolvedItem[]; missing: string[] } {
  const grid = createWalkGrid(room);
  // 빈 방에서도 닿지 않는 곳까지 요구하면 아무것도 놓지 못한다
  const { reached: open } = walk(grid, room.entry);
  const mustReach = room.mustReach.filter((goal) => canReach(open, grid, goal));
  let states: State[] = [{ placed: [], items: [], score: 0, missing: [], reachableArea: 0, accessGroups: [], grid: grid }];

  for (const group of groups) {
    const ids = group.variants[0]?.map(({ id }) => id) ?? [];
    const candidates = listCandidates(room, assets, group);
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
        const nextGrid = blockCells(state.grid, candidate.items);
        const { reached, count } = walk(nextGrid, room.entry);
        const accessGroups = candidate.access.length > 0 ? [...state.accessGroups, candidate.access] : state.accessGroups;
        if (!mustReach.every((goal) => canReach(reached, nextGrid, goal))) continue;
        if (!accessGroups.every((goals) => goals.some((goal) => canReach(reached, nextGrid, goal)))) continue;
        const reachableArea = count * STEP * STEP;
        tried.push(candidate);
        accepted.push({
          placed: [...state.placed, ...candidate.placed], items: [...state.items, ...candidate.items], grid: nextGrid, accessGroups, reachableArea,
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
  return best;
}

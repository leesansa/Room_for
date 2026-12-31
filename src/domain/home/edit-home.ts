import type { Vec2 } from "../schema/common";
import type { HomeDraft } from "../schema/home-draft";
import { validateFloorplan } from "../validation/validate-floorplan";
import { buildHome, type DraftWall, getAreaSqm, getScale, HOME_WALL_THICKNESS, isOnLine, splitWalls } from "./build-home";

/** 수정하는 동안 초안의 1단위는 1 cm다. 한 벽을 옮겨도 다른 방의 크기가 바뀌지 않는다 */
const CM = 0.01;
/** 나란한 벽에 이만큼 다가가면 줄을 맞춘다. 단추 한 번(5 cm)보다 작아야 다시 떼어 낼 수 있다 */
const SNAP_CM = 3;
const NEW_OPENING_CM = { door: 80, window: 120, passage: 90 };
const SEARCH_STEP_CM = 5;
/** 문이 옆 벽에 닿지 않으려면 벽 중심선에서 떨어져야 하는 거리 */
const CORNER_GAP_CM = (HOME_WALL_THICKNESS / CM) / 2 + 1;

/** 받아들이는 집 면적(m²) */
export const AREA_RANGE = [15, 400] as const;

export type DraftOpening = HomeDraft["openings"][number];
export type OpeningType = DraftOpening["type"];

export const isAlongX = ({ from, to }: { from: Vec2; to: Vec2 }): boolean => from[1] === to[1];
const shift = ([x, z]: Vec2, axis: 0 | 1, delta: number): Vec2 => (axis === 0 ? [x + delta, z] : [x, z + delta]);
const isSame = (a: Vec2, b: Vec2): boolean => a[0] === b[0] && a[1] === b[1];
const withArea = (draft: HomeDraft): HomeDraft => ({ ...draft, areaSqm: getAreaSqm(draft, CM) });
const findWall = (draft: HomeDraft, opening: { from: Vec2; to: Vec2 }): DraftWall | undefined =>
  splitWalls(draft).find(({ from, to }) => isOnLine(opening.from, [from, to]) && isOnLine(opening.to, [from, to]));

export const isValidHome = (draft: HomeDraft): boolean =>
  draft.openings.every((opening) => findWall(draft, opening)) && validateFloorplan(buildHome(draft)).length === 0;

/** 그림 단위의 초안을 cm로 바꾼다. 면적을 고친 초안에 다시 쓰면 집 전체가 그 면적에 맞게 커지거나 작아진다 */
export function toCmDraft(draft: HomeDraft): HomeDraft {
  const ratio = getScale(draft) / CM;
  const scale = ([x, z]: Vec2): Vec2 => [x * ratio, z * ratio];
  return {
    ...draft,
    ...(draft.extensionArea ? { extensionArea: draft.extensionArea * ratio * ratio } : {}),
    rooms: draft.rooms.map((room) => ({ ...room, corners: room.corners.map(scale) })),
    openings: draft.openings.map((opening) => ({ ...opening, from: scale(opening.from), to: scale(opening.to) })),
  };
}

export const changeAreaBasis = (draft: HomeDraft, areaBasis: HomeDraft["areaBasis"]): HomeDraft => withArea({ ...draft, areaBasis });

/** 0에서 delta까지 가다가 막히기 직전까지만 움직인다 */
function moveUntilBlocked(draft: HomeDraft, delta: number, change: (delta: number) => HomeDraft): HomeDraft {
  // 면적이 축척을 정하므로 면적부터 맞춘 뒤에 검사한다
  const move = (distance: number): HomeDraft => withArea(change(distance));
  const wanted = move(delta);
  if (isValidHome(wanted)) return wanted;
  let [free, blocked] = [0, Math.trunc(Math.abs(delta)) + 1];
  while (blocked - free > 1) {
    const middle = Math.floor((free + blocked) / 2);
    if (isValidHome(move(Math.sign(delta) * middle))) free = middle;
    else blocked = middle;
  }
  return free === 0 ? draft : move(Math.sign(delta) * free);
}

/** 벽과 일직선으로 이어진 벽을 함께 옮기고, 옆 벽의 문과 창문에 닿으면 밀고 간다. 양수는 오른쪽이나 아래쪽 */
export function moveWall(draft: HomeDraft, wallId: string, delta: number): HomeDraft {
  const walls = splitWalls(draft);
  const picked = walls.find(({ id }) => id === wallId);
  if (!picked) return draft;
  const axis = isAlongX(picked) ? 1 : 0;
  const line = walls.filter((wall) => isAlongX(wall) === isAlongX(picked) && wall.from[axis] === picked.from[axis]);
  const run = new Set([picked]);
  // Set은 도는 중에 더한 벽도 이어서 돈다
  for (const { from, to } of run) {
    line.filter((wall) => [wall.from, wall.to].some((end) => isSame(end, from) || isSame(end, to))).forEach((wall) => run.add(wall));
  }
  const isOnRun = (point: Vec2): boolean => [...run].some(({ from, to }) => isOnLine(point, [from, to]));

  const besideRun = new Set(draft.openings.filter((opening) => {
    const own = findWall(draft, opening);
    return own && !run.has(own) && (isOnRun(own.from) || isOnRun(own.to));
  }).map(({ id }) => id));

  const move = (distance: number): HomeDraft => {
    const target = picked.from[axis] + distance;
    const near = walls.filter((wall) => isAlongX(wall) === isAlongX(picked) && !run.has(wall)).map((wall) => wall.from[axis])
      .find((value) => Math.abs(value - target) <= SNAP_CM);
    const place = (point: Vec2): Vec2 => (axis === 0 ? [near ?? target, point[1]] : [point[0], near ?? target]);
    const push = (opening: DraftOpening): DraftOpening => {
      const ends = [opening.from[axis], opening.to[axis]];
      const gap = Math.min(...ends) > picked.from[axis]
        ? Math.max(0, (near ?? target) + CORNER_GAP_CM - Math.min(...ends))
        : Math.min(0, (near ?? target) - CORNER_GAP_CM - Math.max(...ends));
      return { ...opening, from: shift(opening.from, axis, gap), to: shift(opening.to, axis, gap) };
    };
    return {
      ...draft,
      rooms: draft.rooms.map((room) => ({ ...room, corners: room.corners.map((corner) => (isOnRun(corner) ? place(corner) : corner)) })),
      openings: draft.openings.map((opening) => {
        if (isOnRun(opening.from) && isOnRun(opening.to)) return { ...opening, from: place(opening.from), to: place(opening.to) };
        return besideRun.has(opening.id) ? push(opening) : opening;
      }),
    };
  };
  return moveUntilBlocked(draft, delta, move);
}

const replaceOpening = (draft: HomeDraft, id: string, change: (opening: DraftOpening) => DraftOpening): HomeDraft =>
  ({ ...draft, openings: draft.openings.map((opening) => (opening.id === id ? change(opening) : opening)) });

/** 문이나 창문을 벽을 따라 옮긴다. 양수는 오른쪽이나 아래쪽 */
export const moveOpening = (draft: HomeDraft, id: string, delta: number): HomeDraft =>
  moveUntilBlocked(draft, delta, (distance) => replaceOpening(draft, id, (opening) => {
    const axis = isAlongX(opening) ? 0 : 1;
    return { ...opening, from: shift(opening.from, axis, distance), to: shift(opening.to, axis, distance) };
  }));

export const getOpeningWidth = ({ from, to }: { from: Vec2; to: Vec2 }): number => Math.abs(to[0] - from[0]) + Math.abs(to[1] - from[1]);

/** 가운데를 그대로 두고 너비를 바꾼다. 자리가 없으면 null */
export function resizeOpening(draft: HomeDraft, id: string, width: number): HomeDraft | null {
  const next = replaceOpening(draft, id, (opening) => {
    const axis = isAlongX(opening) ? 0 : 1;
    const grow = ((width - getOpeningWidth(opening)) / 2) * Math.sign(opening.to[axis] - opening.from[axis]);
    return { ...opening, from: shift(opening.from, axis, -grow), to: shift(opening.to, axis, grow) };
  });
  return width > 0 && isValidHome(next) ? next : null;
}

export const removeOpening = (draft: HomeDraft, id: string): HomeDraft =>
  ({ ...draft, openings: draft.openings.filter((opening) => opening.id !== id) });

/** 벽의 가운데에서 가장 가까운 빈자리에 놓는다. 자리가 없으면 null */
export function addOpening(draft: HomeDraft, wallId: string, type: OpeningType): { draft: HomeDraft; id: string } | null {
  const wall = splitWalls(draft).find(({ id }) => id === wallId);
  if (!wall) return null;
  const axis = isAlongX(wall) ? 0 : 1;
  const start = wall.from[axis] < wall.to[axis] ? wall.from : wall.to;
  const width = NEW_OPENING_CM[type];
  const room = getOpeningWidth(wall) - width;
  let count = 1;
  while (draft.openings.some(({ id }) => id === `new-${type}-${count}`)) count += 1;
  const id = `new-${type}-${count}`;
  const offsets = Array.from({ length: Math.max(0, Math.floor(room / SEARCH_STEP_CM) + 1) }, (_, i) => i * SEARCH_STEP_CM)
    .sort((a, b) => Math.abs(a - room / 2) - Math.abs(b - room / 2));
  for (const offset of offsets) {
    const line = { id, from: shift(start, axis, offset), to: shift(start, axis, offset + width) };
    const next: HomeDraft = { ...draft, openings: [...draft.openings, type === "door" ? { ...line, type, swing: "left" } : { ...line, type }] };
    if (isValidHome(next)) return { draft: next, id };
  }
  return null;
}

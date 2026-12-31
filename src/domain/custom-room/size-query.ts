import type { StudioSize } from "./studio";

/** 입력 화면과 주소가 함께 쓰는 치수. 모두 센티미터 정수다 */
export type RoomSizeCm = {
  width: number;
  depth: number;
  doorWall: "east" | "south";
  /** 동쪽이면 욕실 벽에서, 남쪽이면 서쪽 벽에서 문까지 */
  doorAt: number;
  windowWidth: number;
  /** 북쪽 벽에서 창문까지 */
  windowAt: number;
  /** 창문이 오른쪽, 욕실이 왼쪽인 집. 나머지 치수는 뒤집기 전 도면을 기준으로 한다 */
  isMirrored: boolean;
};
export type Range = readonly [min: number, max: number];

export const WIDTH_RANGE: Range = [400, 700];
export const DEPTH_RANGE: Range = [300, 500];
/** 이보다 좁으면 침대 같은 핵심 가구가 빠진다 */
export const MIN_AREA_SQM = 14;
export const DEFAULT_SIZE: RoomSizeCm = { width: 550, depth: 360, doorWall: "east", doorAt: 15, windowWidth: 220, windowAt: 70, isMirrored: false };

const DOOR_WIDTH = 90;
const BATH_DEPTH = 125;
/** 문과 창문이 모서리 벽을 파고들지 않게 띄우는 거리 */
const DOOR_MARGIN = 15;
const WINDOW_MARGIN = 30;

const clamp = (value: number, [min, max]: Range): number => Math.min(max, Math.max(min, value));
const isWithin = (value: number, [min, max]: Range): boolean => Number.isInteger(value) && value >= min && value <= max;

export const getAreaSqm = ({ width, depth }: Pick<RoomSizeCm, "width" | "depth">): number => (width * depth) / 10_000;

export const hasValidOutline = ({ width, depth }: Pick<RoomSizeCm, "width" | "depth">): boolean =>
  isWithin(width, WIDTH_RANGE) && isWithin(depth, DEPTH_RANGE) && getAreaSqm({ width, depth }) >= MIN_AREA_SQM;

export const getDoorRange = ({ width, depth, doorWall }: RoomSizeCm): Range =>
  [DOOR_MARGIN, (doorWall === "east" ? depth - BATH_DEPTH : width) - DOOR_WIDTH - DOOR_MARGIN];
export const getWindowWidthRange = ({ depth }: RoomSizeCm): Range => [80, Math.min(240, depth - WINDOW_MARGIN * 2)];
export const getWindowRange = ({ depth, windowWidth }: RoomSizeCm): Range => [WINDOW_MARGIN, depth - WINDOW_MARGIN - windowWidth];

/** 방 크기가 바뀌어 벽을 벗어난 문과 창문을 가장 가까운 자리로 옮긴다 */
export function fitOpenings(size: RoomSizeCm): RoomSizeCm {
  const windowWidth = clamp(size.windowWidth, getWindowWidthRange(size));
  return { ...size, windowWidth, doorAt: clamp(size.doorAt, getDoorRange(size)), windowAt: clamp(size.windowAt, getWindowRange({ ...size, windowWidth })) };
}

export function toStudioSize(size: RoomSizeCm): StudioSize {
  const { width, depth, doorWall, doorAt, windowWidth, windowAt } = size;
  // 도면의 남쪽 벽은 동쪽 끝에서 시작한다
  const doorOffset = doorWall === "east" ? doorAt : width - DOOR_WIDTH - doorAt;
  return {
    width: width / 100, depth: depth / 100,
    door: { wall: doorWall, offset: doorOffset / 100 },
    window: { offset: windowAt / 100, width: windowWidth / 100 },
  };
}

/** 주소에서 치수를 읽는다. 방 크기를 쓸 수 없으면 기본 방으로 열고 알린다 */
export function parseSizeQuery(query: URLSearchParams): { size: RoomSizeCm; isRejected: boolean } {
  const read = (name: string, fallback: number): number => {
    const raw = query.get(name);
    return raw !== null && /^\d{1,4}$/.test(raw) ? Number(raw) : raw === null ? fallback : Number.NaN;
  };
  const orDefault = (value: number, fallback: number): number => (Number.isNaN(value) ? fallback : value);
  const outline = { width: read("w", DEFAULT_SIZE.width), depth: read("d", DEFAULT_SIZE.depth) };
  if (!hasValidOutline(outline)) return { size: DEFAULT_SIZE, isRejected: true };
  return {
    isRejected: false,
    size: fitOpenings({
      ...outline,
      doorWall: query.get("door") === "south" ? "south" : "east",
      doorAt: orDefault(read("doorAt", DEFAULT_SIZE.doorAt), DEFAULT_SIZE.doorAt),
      windowWidth: orDefault(read("win", DEFAULT_SIZE.windowWidth), DEFAULT_SIZE.windowWidth),
      windowAt: orDefault(read("winAt", DEFAULT_SIZE.windowAt), DEFAULT_SIZE.windowAt),
      isMirrored: query.get("flip") === "1",
    }),
  };
}

/** utm 같은 다른 쿼리는 그대로 두고 치수만 바꾼다 */
export function writeSizeQuery(href: string, size: RoomSizeCm): string {
  const url = new URL(href);
  const values = { w: size.width, d: size.depth, door: size.doorWall, doorAt: size.doorAt, win: size.windowWidth, winAt: size.windowAt };
  for (const [name, value] of Object.entries(values)) url.searchParams.set(name, String(value));
  if (size.isMirrored) url.searchParams.set("flip", "1");
  else url.searchParams.delete("flip");
  return url.toString();
}

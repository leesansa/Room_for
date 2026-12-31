import { isInsidePolygon, signedArea } from "../floorplan/polygon";
import { buildWallShape, getNode, getWallFrame, wallPoint } from "../floorplan/wall-shape";
import { arrangeGroups, distance, type Group, type GroupItem, type RoomFacts } from "../placement/arrange-groups";
import type { FurnitureAsset } from "../schema/asset";
import type { Vec2 } from "../schema/common";
import type { Floorplan, Room } from "../schema/floorplan";
import type { HomeDraft } from "../schema/home-draft";
import type { PlacedItem } from "../schema/placed-item";
import { getDoorZones } from "../validation/validate-layout";
import { HOME_WALL_THICKNESS } from "./build-home";

/** 창문 앞 가구를 살피는 깊이. 발코니로 나가는 창 앞은 이만큼 비운다 */
const WINDOW_DEPTH = 0.55;
/** 문 앞에 사람이 서는 자리 */
const STAND = HOME_WALL_THICKNESS / 2 + 0.38;

const bed = (assetId: string, depth: number): GroupItem => ({ id: "bed", assetId, at: [0, depth / 2] });
const nightstand = (side: "left" | "right"): GroupItem[] => [
  { id: `nightstand-${side}`, assetId: "nightstand-45", at: [side === "left" ? -1.06 : 1.06, 0.2] },
  { id: `lamp-${side}`, assetId: "table-lamp-22", at: [0, 0], on: `nightstand-${side}` },
];
const PLANT: Group = { anchor: "wall", variants: [[{ id: "plant", assetId: "plant-45", at: [0, 0.225] }]], cornerBonus: 2, pull: { window: 0.4 }, importance: 2 };
const tv = (): GroupItem[] => [{ id: "tv-stand", assetId: "tv-stand-160", at: [0, 0.2], isAcross: true }, { id: "tv", assetId: "tv-120", at: [0, 0], on: "tv-stand" }];
const sofa: GroupItem = { id: "sofa", assetId: "sofa-200", at: [0, 0.425] };
const smallSofa: GroupItem = { id: "sofa", assetId: "sofa-130", at: [0, 0.36] };
const table: GroupItem = { id: "table", assetId: "low-table-100", at: [0, 1.5] };
const rug: GroupItem = { id: "rug", assetId: "rug-160", at: [0, 1.5] };

const MASTER_BEDROOM: readonly Group[] = [
  {
    anchor: "wall", importance: 100, centering: 0.8, frontBonus: 1, windowPenalty: 1.5, pull: { door: -0.4 }, access: [[-1.15, 1.5], [1.15, 1.5]],
    variants: [
      [bed("bed-160", 2.05), ...nightstand("left"), ...nightstand("right")],
      [bed("bed-160", 2.05), ...nightstand("left")],
      [bed("bed-160", 2.05), ...nightstand("right")],
      [bed("bed-160", 2.05)],
      [bed("bed-110", 2)],
    ],
  },
  {
    anchor: "wall", importance: 40, cornerBonus: 2, frontBonus: 4, access: [[0, 1]],
    variants: [[{ id: "wardrobe", assetId: "wardrobe-160", at: [0, 0.3] }], [{ id: "wardrobe", assetId: "wardrobe-80", at: [0, 0.3] }]],
  },
  PLANT,
];

const LIVING_ROOM: readonly Group[] = [
  {
    anchor: "wall", importance: 100, centering: 0.6, frontBonus: 4, windowPenalty: 5, pull: { window: 0.8 }, access: [[-1.35, 1], [1.35, 1], [0, 2.2]],
    variants: [[sofa, table, rug, ...tv()], [sofa, table, ...tv()], [smallSofa, table, ...tv()], [sofa, table, rug], [sofa], [smallSofa]],
  },
  PLANT,
  { anchor: "wall", importance: 2, cornerBonus: 1, pull: { window: 0.3 }, variants: [[{ id: "floor-lamp", assetId: "floor-lamp-35", at: [0, 0.175] }]] },
];

type RoomDraft = HomeDraft["rooms"][number];

/** 사용자가 고친 이름을 AI가 읽은 용도보다 먼저 믿는다. 용도를 저장하지 않던 때의 집도 이름으로 알 수 있다 */
function getKind({ name, kind }: RoomDraft): RoomDraft["kind"] {
  if (name.includes("거실")) return "living";
  return /안방|침실|^(작은|큰)?방/.test(name) ? "bedroom" : kind;
}

function describeRoom(floorplan: Floorplan, room: Room, balconyWallIds: ReadonlySet<string>): RoomFacts | null {
  const nodes = room.boundary.map((id) => getNode(floorplan, id));
  // 옆방의 모서리 때문에 나뉜 벽을 하나로 이어야 그 자리를 가로질러 가구를 놓을 수 있다
  const boundary = nodes.filter(([x, z], i) => {
    const before = nodes.at(i - 1) ?? [x, z];
    const after = nodes[(i + 1) % nodes.length] ?? [x, z];
    return Math.abs((x - before[0]) * (after[1] - z) - (z - before[1]) * (after[0] - x)) > 1e-9;
  });
  const walls = room.boundary.flatMap((from, i) => {
    const to = room.boundary[(i + 1) % room.boundary.length];
    return floorplan.walls.filter((wall) => (wall.from === from && wall.to === to) || (wall.from === to && wall.to === from));
  });

  const openings = walls.flatMap((wall) => wall.openings.map((opening) => {
    const frame = getWallFrame(floorplan, wall);
    const middle = opening.offset + opening.width / 2;
    const side = isInsidePolygon(wallPoint(frame, middle, 0.1), boundary) ? 1 : -1;
    const at = (along: number, depth: number): Vec2 => wallPoint(frame, along, side * depth);
    const end = opening.offset + opening.width;
    return {
      type: opening.type === "window" && !balconyWallIds.has(wall.id) ? "window" as const : "way" as const,
      id: opening.id, width: opening.width, middle: at(middle, 0), stand: at(middle, STAND),
      zone: [at(opening.offset, 0), at(end, 0), at(end, WINDOW_DEPTH), at(opening.offset, WINDOW_DEPTH)] satisfies Vec2[],
    };
  }));
  const ways = openings.filter(({ type }) => type === "way");
  const windows = openings.filter(({ type }) => type === "window").sort((a, b) => b.width - a.width);
  const [entrance] = ways;
  if (!entrance) return null;
  const light = windows[0] ?? openings.find(({ id, type }) => type === "way" && walls.some((wall) => balconyWallIds.has(wall.id) && wall.openings.some((opening) => opening.id === id)));

  return {
    floorplan, boundary, fixtures: [],
    wallThicknesses: boundary.map(() => HOME_WALL_THICKNESS),
    windowStops: boundary.map((start, i) => {
      const end = boundary[(i + 1) % boundary.length] ?? start;
      return windows.filter(({ middle }) => Math.abs(distance(start, middle) + distance(middle, end) - distance(start, end)) < 1e-6).map(({ middle }) => distance(start, middle));
    }),
    wallQuads: walls.flatMap((wall) => buildWallShape(floorplan, { ...wall, openings: [] }).prisms.map(({ quad }) => quad)),
    keepClear: [...getDoorZones(floorplan).map(({ zone }) => zone), ...ways.map(({ zone }) => zone)],
    windowZones: windows.map(({ zone }) => zone),
    landmarks: { door: entrance.stand, ...(light ? { window: light.stand } : {}) },
    entry: entrance.stand,
    mustReach: ways.slice(1).map(({ stand }) => stand),
  };
}

/** 안방(없으면 가장 넓은 침실)과 거실에 가구를 놓는다. 같은 집에는 항상 같은 배치를 만든다 */
export function furnishHome(draft: HomeDraft, floorplan: Floorplan, assets: Readonly<Record<string, FurnitureAsset>>): PlacedItem[] {
  const boundaryOf = (roomId: string): Set<string> => new Set(floorplan.rooms.find(({ id }) => id === roomId)?.boundary);
  const balconies = draft.rooms.filter(({ isBalcony }) => isBalcony).map(({ id }) => boundaryOf(id));
  const balconyWallIds = new Set(floorplan.walls.filter(({ from, to }) => balconies.some((nodes) => nodes.has(from) && nodes.has(to))).map(({ id }) => id));

  return ([["bedroom", MASTER_BEDROOM], ["living", LIVING_ROOM]] as const).flatMap(([kind, groups]) => {
    // 문을 읽지 못한 방은 어디로 드나드는지 몰라 건너뛴다
    const [found] = draft.rooms.filter((room) => getKind(room) === kind)
      .sort((a, b) => Number(b.name.includes("안방")) - Number(a.name.includes("안방")) || signedArea(b.corners) - signedArea(a.corners)).flatMap(({ id }) => {
      const room = floorplan.rooms.find((other) => other.id === id);
      const facts = room && describeRoom(floorplan, room, balconyWallIds);
      return facts ? [{ room, facts }] : [];
    });
    if (!found) return [];
    const { room, facts } = found;
    const nameOf = (id: string): string => `${room.id}-${id}`;
    return arrangeGroups(facts, groups, assets).placed.map((item): PlacedItem => ({
      ...item, id: nameOf(item.id),
      mount: item.mount.type === "surface" ? { ...item.mount, itemId: nameOf(item.mount.itemId) } : item.mount,
    }));
  });
}

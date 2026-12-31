import type { Vec2 } from "../schema/common";
import { type Floorplan, FloorplanSchema } from "../schema/floorplan";

/** 길이는 모두 미터이며, 표기 치수처럼 벽 중심선 기준이다 */
export type StudioSize = {
  /** 창문이 있는 서쪽 벽에서 맞은편까지 */
  width: number;
  depth: number;
  /** 동쪽이면 욕실 벽에서, 남쪽이면 동쪽 끝에서 문까지의 거리 */
  door: { wall: "east" | "south"; offset: number };
  /** 북쪽 끝에서 창문까지의 거리 */
  window: { offset: number; width: number };
};

const OUTER = 0.16;
const INNER = 0.1;
const BATH = { width: 1.85, depth: 1.25 };

/** 욕실은 북동쪽 모서리, 주방은 그 옆 북쪽 벽에 고정한 직사각형 원룸을 만든다 */
export function buildStudioFloorplan({ width, depth, door, window }: StudioSize): Floorplan {
  const bathX = width - BATH.width;
  const entrance = { id: "entrance-door", type: "door", offset: door.offset, width: 0.9, height: 2.05, hinge: "start", swing: "left" };
  const floor = (id: string, assetId: string, at: Vec2, rotationDeg = 0) => ({ id, assetId, mount: { type: "floor", at }, rotationDeg });
  const mounted = (id: string, assetId: string, wallId: string, offset: number, height: number) =>
    ({ id, assetId, mount: { type: "wall", wallId, offset, height, side: "right" } });

  return FloorplanSchema.parse({
    schemaVersion: 1,
    id: "custom",
    name: "내 원룸",
    nominalAreaSqm: Math.round(width * depth * 10) / 10,
    ceilingHeight: 2.4,
    nodes: {
      "north-west": [0, 0], "bath-north": [bathX, 0], "north-east": [width, 0], "bath-east": [width, BATH.depth],
      "south-east": [width, depth], "south-west": [0, depth], "bath-corner": [bathX, BATH.depth],
    },
    walls: [
      { id: "north-main", from: "north-west", to: "bath-north", thickness: OUTER, openings: [] },
      { id: "north-bath", from: "bath-north", to: "north-east", thickness: OUTER, openings: [] },
      { id: "east-bath", from: "north-east", to: "bath-east", thickness: OUTER, openings: [] },
      { id: "east-main", from: "bath-east", to: "south-east", thickness: OUTER, openings: door.wall === "east" ? [entrance] : [] },
      { id: "south", from: "south-east", to: "south-west", thickness: OUTER, openings: door.wall === "south" ? [entrance] : [] },
      {
        id: "west", from: "south-west", to: "north-west", thickness: OUTER,
        openings: [{ id: "main-window", type: "window", offset: depth - window.offset - window.width, width: window.width, height: 1.35, sillHeight: 0.8 }],
      },
      { id: "bath-west", from: "bath-north", to: "bath-corner", thickness: INNER, openings: [] },
      {
        id: "bath-south", from: "bath-corner", to: "bath-east", thickness: INNER,
        openings: [{ id: "bath-door", type: "door", offset: 0.7, width: 0.7, height: 2, hinge: "start", swing: "left" }],
      },
    ],
    rooms: [
      { id: "main", name: "방", boundary: ["north-west", "bath-north", "bath-corner", "bath-east", "south-east", "south-west"] },
      { id: "bath", name: "욕실", boundary: ["bath-north", "north-east", "bath-east", "bath-corner"], floorMaterial: "tile" },
    ],
    fixtures: [
      floor("kitchen-counter", "kitchen-counter-130", [bathX - 1.35, 0.355]),
      mounted("kitchen-upper", "kitchen-upper-130", "north-main", bathX - 1.35, 1.5),
      floor("fridge", "fridge-55", [bathX - 0.39, 0.355]),
      floor("toilet", "toilet-38", [bathX + 0.35, 0.6], 90),
      floor("basin", "basin-45", [width - 0.25, 0.9], -90),
      mounted("shower", "shower-30", "north-bath", 1.2, 1),
    ],
    cutawayWallIds: ["east-main", "south"],
  });
}

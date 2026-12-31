import { buildWallShape, getNode, getWallFrame, wallPoint } from "../floorplan/wall-shape";
import { arrangeGroups, center, distance, type Landmark, type RoomFacts, STEP } from "../placement/arrange-groups";
import { type ResolvedItem, resolveItems } from "../placement/resolve-items";
import type { FurnitureAsset } from "../schema/asset";
import type { Vec2 } from "../schema/common";
import type { Floorplan } from "../schema/floorplan";
import { type Layout, LayoutSchema } from "../schema/layout";
import { getDoorZones } from "../validation/validate-layout";
import type { Recipe } from "./recipes";

type AssetMap = Readonly<Record<string, FurnitureAsset>>;

const KITCHEN_FRONT = 0.6;

function describeRoom(floorplan: Floorplan, assets: AssetMap): RoomFacts {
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
  const north = floorplan.walls.find(({ id }) => id === "north-main");
  const northLength = north ? getWallFrame(floorplan, north).length : 0;
  const kitchenFront = 0.355 + 0.55 / 2;
  const middleOfWindow = window.offset + window.width / 2;

  return {
    floorplan, boundary, wallQuads, fixtures,
    wallThicknesses: walls.map(({ thickness }) => thickness),
    windowStops: walls.map((wall) => (wall === windowWall ? [windowFrame.length - middleOfWindow, middleOfWindow] : [])),
    windowZones: [[
      wallPoint(windowFrame, window.offset, 0), wallPoint(windowFrame, window.offset + window.width, 0),
      wallPoint(windowFrame, window.offset + window.width, -0.5), wallPoint(windowFrame, window.offset, -0.5),
    ]],
    keepClear: [...doors.map(({ zone }) => zone), [
      [counter.at[0] - 0.65, 0], [fridge.at[0] + 0.28, 0], [fridge.at[0] + 0.28, kitchenFront + KITCHEN_FRONT], [counter.at[0] - 0.65, kitchenFront + KITCHEN_FRONT],
    ]],
    landmarks: { window: wallPoint(windowFrame, middleOfWindow, -0.5), kitchen: counter.at, door: wallPoint(entranceFrame, entrance.offset + entrance.width / 2, -0.5) },
    mounts: {
      window: { wallId: windowWall.id, offsets: [middleOfWindow] },
      "north-wall": { wallId: "north-main", offsets: Array.from({ length: Math.floor(northLength / STEP) }, (_, i) => i * STEP) },
    },
    entry: wallPoint(entranceFrame, entrance.offset + entrance.width / 2, -0.45),
    mustReach: [
      [counter.at[0], kitchenFront + 0.4], [fridge.at[0], kitchenFront + 0.4],
      ...doors.filter(({ id }) => id === "bath-door").map(({ zone }) => {
        const [x] = center(zone);
        return [x, Math.max(...zone.map(([, z]) => z)) - 0.1] satisfies Vec2;
      }),
    ],
  };
}

export type Arrangement = { layout: Layout; missingAssetIds: string[] };

/** 레시피의 가구를 원룸에 놓고 이름표와 배치 표를 붙인다 */
export function arrangeFurniture(floorplan: Floorplan, presetId: string, recipe: Recipe, assets: AssetMap): Arrangement {
  const room = describeRoom(floorplan, assets);
  const best = arrangeGroups(room, recipe.groups, assets);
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
  const near = (Object.entries(room.landmarks) as [Landmark, Vec2][])
    .map(([name, at]) => ({ name, gap: distance(at, item.at) })).sort((a, b) => a.gap - b.gap)[0];
  if (!near || near.gap > 1.8) return "안쪽 벽";
  return { window: "창가", kitchen: "주방 옆", door: "현관 옆" }[near.name];
}

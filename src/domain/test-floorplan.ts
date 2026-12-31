import { FloorplanSchema, type Floorplan } from "./schema/floorplan";

/** 테스트용 4×3 m 방. 북쪽 벽은 창문, 남쪽 벽은 문이 있고 남쪽 벽만 두껍다 */
export function createTestFloorplan(): Floorplan {
  return FloorplanSchema.parse({
    schemaVersion: 1, id: "test", name: "테스트", nominalAreaSqm: 12, ceilingHeight: 2.4,
    nodes: { a: [0, 0], b: [4, 0], c: [4, 3], d: [0, 3] },
    walls: [
      { id: "north", from: "a", to: "b", thickness: 0.2, openings: [{ id: "win", type: "window", offset: 1, width: 1.2, height: 1, sillHeight: 0.9 }] },
      { id: "east", from: "b", to: "c", thickness: 0.2, openings: [] },
      { id: "south", from: "c", to: "d", thickness: 0.4, openings: [{ id: "door", type: "door", offset: 1, width: 0.9, height: 2, hinge: "start", swing: "left" }] },
      { id: "west", from: "d", to: "a", thickness: 0.2, openings: [] },
    ],
    rooms: [{ id: "main", name: "방", boundary: ["a", "b", "c", "d"] }],
    fixtures: [], cutawayWallIds: ["south"],
  });
}

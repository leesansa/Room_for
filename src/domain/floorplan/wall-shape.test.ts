import { describe, expect, it } from "vitest";
import type { Vec2 } from "../schema/common";
import type { Floorplan } from "../schema/floorplan";
import { createTestFloorplan } from "../test-floorplan";
import { isInsidePolygon, signedArea } from "./polygon";
import { buildWallShape, getFloorplanBounds, type WallPrism } from "./wall-shape";

const shapeOf = (floorplan: Floorplan, id: string) => {
  const wall = floorplan.walls.find((candidate) => candidate.id === id);
  if (!wall) throw new Error(id);
  return buildWallShape(floorplan, wall);
};
const area = ({ quad }: WallPrism): number => Math.abs(signedArea(quad));
const planArea = (floorplan: Floorplan, y: number): number => floorplan.walls
  .flatMap((wall) => buildWallShape(floorplan, wall).prisms)
  .filter(({ y0, y1 }) => y0 <= y && y < y1)
  .reduce((sum, prism) => sum + area(prism), 0);

describe("buildWallShape", () => {
  it("두께가 다른 직교 벽이 틈과 중첩 없이 만난다", () => {
    // 천장 바로 아래에는 개구부가 없으므로 바깥 사각형 - 안쪽 사각형과 같아야 한다
    expect(planArea(createTestFloorplan(), 2.35)).toBeCloseTo(4.2 * 3.3 - 3.8 * 2.7, 6);
  });

  it("창문은 창턱과 상인방만 남기고 비운다", () => {
    const heights = shapeOf(createTestFloorplan(), "north").prisms.map(({ y0, y1 }) => [y0, y1]);
    expect(heights).toEqual([[0, 2.4], [0, 0.9], [1.9, 2.4], [0, 2.4]]);
  });

  it("문은 바닥부터 비운다", () => {
    const heights = shapeOf(createTestFloorplan(), "south").prisms.map(({ y0, y1 }) => [y0, y1]);
    expect(heights).toEqual([[0, 2.4], [2, 2.4], [0, 2.4]]);
  });

  it("T자 접합의 세 번째 벽은 관통하는 벽면에서 끊긴다", () => {
    const base = createTestFloorplan();
    const north = base.walls[0];
    if (!north) throw new Error("north");
    const nodes: Record<string, Vec2> = { ...base.nodes, t: [2, 0], u: [2, 3] };
    const plan = { ...base, nodes, walls: [
      { ...north, id: "north-1", to: "t", openings: [] }, { ...north, id: "north-2", from: "t", openings: [] },
      { ...north, id: "stem", from: "t", to: "u", openings: [] },
    ] };
    expect(shapeOf(plan, "stem").prisms[0]?.quad[0][1]).toBeCloseTo(0.1);
    expect(shapeOf(plan, "north-1").prisms[0]?.quad[1][0]).toBeCloseTo(2);
  });

  it("십자 접합에서 겹치지 않는다", () => {
    const base = createTestFloorplan();
    const wall = (id: string, from: string, to: string) => ({ id, from, to, thickness: 0.2, openings: [] });
    const plan = { ...base,
      nodes: { o: [0, 0], e: [1, 0], w: [-1, 0], n: [0, -1], s: [0, 1] } satisfies Record<string, Vec2>,
      walls: [wall("e", "o", "e"), wall("w", "w", "o"), wall("n", "o", "n"), wall("s", "s", "o")] };
    expect(planArea(plan, 1)).toBeCloseTo(2 * 0.2 + 2 * 0.9 * 0.2);
  });
});

it("경계 상자는 벽 중심선 기준이다", () => {
  expect(getFloorplanBounds(createTestFloorplan())).toEqual({ min: [0, 0], max: [4, 3] });
});

it("오목한 L자 방의 안팎을 구분한다", () => {
  const room: Vec2[] = [[0, 0], [2, 0], [2, 1], [4, 1], [4, 3], [0, 3]];
  expect(signedArea(room)).toBeCloseTo(10);
  expect(isInsidePolygon([1, 0.5], room)).toBe(true);
  expect(isInsidePolygon([3, 0.5], room)).toBe(false);
});

import { expect, it } from "vitest";
import type { Vec2 } from "../schema/common";
import { findShortestGap, formatClearance, measureClearances } from "./clearance";
import type { Footprint } from "./footprint";
import type { ResolvedItem } from "./resolve-items";

const rect = (x0: number, z0: number, x1: number, z1: number): Footprint => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const expectPoint = (actual: Vec2, [x, z]: Vec2): void => {
  expect(actual[0]).toBeCloseTo(x);
  expect(actual[1]).toBeCloseTo(z);
};

it.each<[string, Footprint, Footprint, Vec2, Vec2]>([
  ["일부만 마주 보면 마주 보는 구간의 가운데", rect(0, 0, 1, 2), rect(3, 1, 4, 5), [1, 1.5], [3, 1.5]],
  ["큰 가구가 작은 가구를 마주 볼 때", rect(0, 0, 1, 4), rect(2, 1, 3, 2), [1, 1.5], [2, 1.5]],
  ["어긋나 있으면 가까운 모서리끼리", rect(0, 0, 1, 1), rect(4, 5, 6, 7), [1, 1], [4, 5]],
  ["비스듬한 가구는 튀어나온 모서리에서", rect(0, 0, 1, 4), [[2, 2], [3, 1], [4, 2], [3, 3]], [1, 2], [2, 2]],
])("%s를 잰다", (_, a, b, from, to) => {
  const gap = findShortestGap(a, b);
  expectPoint(gap.from, from);
  expectPoint(gap.to, to);
});

it("회전한 가구의 외곽을 기준으로 잰다", () => {
  const item = (id: string, at: Vec2, rotationDeg: number): ResolvedItem =>
    ({ id, at, rotationDeg, elevation: 0, asset: { schemaVersion: 1, id: "box", name: "상자", shape: "books", dimensions: { w: 2, d: 1, h: 1 } } });
  const [clearance] = measureClearances([item("a", [0, 0], 90), item("b", [3, 0], 0)], [{ label: "사이", betweenItemIds: ["a", "b"] }]);
  expect(clearance?.distance).toBeCloseTo(1.5);
});

it("넓게 말하지 않도록 내림하되 소수점 오차는 무시한다", () => {
  expect(formatClearance(0.819)).toBe("81 cm");
  expect(formatClearance(2.41 - 1.6)).toBe("81 cm");
});

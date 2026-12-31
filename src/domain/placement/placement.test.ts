import { describe, expect, it } from "vitest";
import type { FurnitureAsset } from "../schema/asset";
import type { Vec2 } from "../schema/common";
import type { PlacedItem } from "../schema/placed-item";
import { createTestFloorplan } from "../test-floorplan";
import { areColliding } from "./footprint";
import { resolveItems, type ResolvedItem } from "./resolve-items";
import { rotateVec2 } from "./rotation";

const box = (w: number, d: number, h: number): FurnitureAsset =>
  ({ schemaVersion: 1, id: "box", name: "상자", shape: "books", dimensions: { w, d, h } });
const placed = (at: Vec2, rotationDeg = 0, asset = box(1, 1, 1), elevation = 0): ResolvedItem =>
  ({ id: "x", asset, at, elevation, rotationDeg });

it("양의 회전은 정면 +Z를 +X로 돌린다", () => {
  const [x, z] = rotateVec2([0, 1], 90);
  expect(x).toBeCloseTo(1);
  expect(z).toBeCloseTo(0);
});

describe("resolveItems", () => {
  const assets = { box: box(1, 0.4, 0.5) };
  const resolve = (items: PlacedItem[]) => resolveItems(createTestFloorplan(), items, assets);

  it.each([
    ["north", [1, 0.3], 0], ["east", [3.7, 1], -90], ["south", [3, 2.6], 180], ["west", [0.3, 2], 90],
  ] as const)("%s 벽걸이는 벽 안쪽 면에 붙어 실내를 본다", (wallId, [x, z], facing) => {
    const [item] = resolve([{ id: "a", assetId: "box", rotationDeg: 0, mount: { type: "wall", wallId, offset: 1, height: 1.2, side: "right" } }]);
    expect(item?.at[0]).toBeCloseTo(x);
    expect(item?.at[1]).toBeCloseTo(z);
    expect(Math.cos(((item?.rotationDeg ?? 0) - facing) * Math.PI / 180)).toBeCloseTo(1);
    expect(item?.elevation).toBe(1.2);
  });

  it("가구 위 소품은 부모의 회전과 높이를 따른다", () => {
    const items = resolve([
      { id: "desk", assetId: "box", rotationDeg: 90, mount: { type: "floor", at: [2, 1] } },
      { id: "lamp", assetId: "box", rotationDeg: 0, mount: { type: "surface", itemId: "desk", at: [0.3, 0] } },
    ]);
    expect(items[1]).toMatchObject({ elevation: 0.5, rotationDeg: 90 });
    expect(items[1]?.at[0]).toBeCloseTo(2);
    expect(items[1]?.at[1]).toBeCloseTo(0.7);
  });

  it("없는 에셋, 벽, 부모는 오류다", () => {
    const base = { id: "a", assetId: "box", rotationDeg: 0 };
    expect(() => resolve([{ ...base, assetId: "none", mount: { type: "floor", at: [1, 1] } }])).toThrow("없는 에셋");
    expect(() => resolve([{ ...base, mount: { type: "wall", wallId: "none", offset: 1, height: 1, side: "left" } }])).toThrow("없는 벽");
    expect(() => resolve([{ ...base, mount: { type: "surface", itemId: "a", at: [0, 0] } }])).toThrow("바닥 가구");
  });
});

describe("areColliding", () => {
  it("맞닿으면 충돌이 아니고 겹치면 충돌이다", () => {
    expect(areColliding(placed([0, 0]), placed([1, 0]))).toBe(false);
    expect(areColliding(placed([0, 0]), placed([0.9, 0]))).toBe(true);
  });
  it("회전한 모서리를 고려한다", () => {
    expect(areColliding(placed([0, 0]), placed([1.1, 0], 45))).toBe(true);
    expect(areColliding(placed([0, 0]), placed([1.3, 0], 45))).toBe(false);
  });
  it("높이가 다르거나 러그 위에 있으면 충돌이 아니다", () => {
    expect(areColliding(placed([0, 0]), placed([0, 0], 0, box(1, 1, 1), 1))).toBe(false);
    expect(areColliding(placed([0, 0]), placed([0, 0], 0, box(2, 2, 0.02)))).toBe(false);
  });
});

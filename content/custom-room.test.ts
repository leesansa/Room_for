import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { arrangeFurniture } from "@/domain/custom-room/arrange";
import { mirrorRoom } from "@/domain/custom-room/mirror";
import { RECIPES } from "@/domain/custom-room/recipes";
import { buildStudioFloorplan, type StudioSize } from "@/domain/custom-room/studio";
import { FurnitureAssetSchema } from "@/domain/schema/asset";
import { validateFloorplan } from "@/domain/validation/validate-floorplan";
import { validateLayout } from "@/domain/validation/validate-layout";

const folder = join(import.meta.dirname, "assets");
const assets = Object.fromEntries(readdirSync(folder).map((file) => {
  const asset = FurnitureAssetSchema.parse(JSON.parse(readFileSync(join(folder, file), "utf8")));
  return [asset.id, asset];
}));

const SIZES: [string, StudioSize][] = [
  ["4.6 x 3.2 m", { width: 4.6, depth: 3.2, door: { wall: "east", offset: 0.15 }, window: { offset: 0.7, width: 1.8 } }],
  ["5.5 x 3.6 m", { width: 5.5, depth: 3.6, door: { wall: "east", offset: 0.15 }, window: { offset: 0.7, width: 2.2 } }],
  ["5.5 x 3.6 m, 남쪽 현관", { width: 5.5, depth: 3.6, door: { wall: "south", offset: 0.3 }, window: { offset: 0.7, width: 2.2 } }],
  ["4.4 x 4.8 m", { width: 4.4, depth: 4.8, door: { wall: "east", offset: 0.5 }, window: { offset: 1.4, width: 2 } }],
  ["7 x 3.2 m", { width: 7, depth: 3.2, door: { wall: "east", offset: 0.2 }, window: { offset: 0.6, width: 1.8 } }],
];
const ESSENTIALS: Record<string, string[]> = { wfh: ["desk", "bed"], cat: ["cat-tower", "bed", "sofa"], "home-cafe": ["bar-table", "bed"] };

describe.each(SIZES)("자동 배치 %s", (_, size) => {
  const floorplan = buildStudioFloorplan(size);

  it("도면이 올바르다", () => expect(validateFloorplan(floorplan)).toEqual([]));

  it.each(Object.entries(RECIPES))("%s의 핵심 가구를 겹치지 않게 놓는다", (presetId, recipe) => {
    const { layout } = arrangeFurniture(floorplan, presetId, recipe, assets);
    expect(validateLayout(floorplan, layout, assets)).toEqual([]);
    const mirrored = mirrorRoom(floorplan, [layout]);
    expect(validateFloorplan(mirrored.floorplan)).toEqual([]);
    expect(mirrored.layouts.flatMap((flipped) => validateLayout(mirrored.floorplan, flipped, assets))).toEqual([]);
    expect(layout.items.map(({ id }) => id)).toEqual(expect.arrayContaining(ESSENTIALS[presetId] ?? []));
  });
});

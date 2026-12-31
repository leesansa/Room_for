import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { describe, expect, it } from "vitest";
import type { z } from "zod";
import { FurnitureAssetSchema } from "@/domain/schema/asset";
import { FloorplanSchema } from "@/domain/schema/floorplan";
import { LayoutSchema } from "@/domain/schema/layout";
import { PresetSchema } from "@/domain/schema/preset";
import { validateFloorplan } from "@/domain/validation/validate-floorplan";
import { validateLayout } from "@/domain/validation/validate-layout";

function load<T extends z.ZodType>(folder: string, schema: T): { fileId: string; value: z.infer<T> }[] {
  const root = join(import.meta.dirname, folder);
  return readdirSync(root).filter((file) => file.endsWith(".json")).map((file) => ({
    fileId: basename(file, ".json"),
    value: schema.parse(JSON.parse(readFileSync(join(root, file), "utf8"))),
  }));
}

const floorplans = load("floorplans", FloorplanSchema);
const presets = load("presets", PresetSchema);
const assetFiles = load("assets", FurnitureAssetSchema);
const assets = Object.fromEntries(assetFiles.map(({ value }) => [value.id, value]));

it("파일 이름과 id가 같다", () => {
  for (const { fileId, value } of [...floorplans, ...presets, ...assetFiles]) expect(value.id).toBe(fileId);
});

describe.each(floorplans)("도면 $fileId", ({ value: floorplan }) => {
  it("위상 계약을 지킨다", () => expect(validateFloorplan(floorplan)).toEqual([]));

  it.each(load(`layouts/${floorplan.id}`, LayoutSchema))("배치 $fileId에 충돌과 끊긴 참조가 없다", ({ fileId, value }) => {
    expect(value).toMatchObject({ floorplanId: floorplan.id, presetId: fileId });
    expect(presets.map((preset) => preset.fileId)).toContain(fileId);
    expect(validateLayout(floorplan, value, assets)).toEqual([]);
  });
});

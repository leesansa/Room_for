import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { getBounds, NodeIO } from "@gltf-transform/core";
import { describe, expect, it } from "vitest";
import type { z } from "zod";
import { FurnitureAssetSchema } from "@/domain/schema/asset";
import { FloorplanSchema } from "@/domain/schema/floorplan";
import { LayoutSchema } from "@/domain/schema/layout";
import { PresetSchema } from "@/domain/schema/preset";
import { PART_COLORS } from "@/scene/materials/colors";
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

describe.each(assetFiles.flatMap(({ value }) => (value.model ? [{ ...value, model: value.model }] : [])))("모델 $id", ({ dimensions: { w, d, h }, model }) => {
  const bytes = readFileSync(join(import.meta.dirname, "../public", model.src));

  it("파일 이름의 해시가 내용과 같다", () => {
    expect(model.src).toContain(`.${createHash("sha256").update(bytes).digest("hex").slice(0, 8)}.`);
  });

  it("치수가 맞고 원점이 바닥 중앙이며 아는 색만 쓴다", async () => {
    const root = (await new NodeIO().readBinary(bytes)).getRoot();
    const scene = root.listScenes()[0];
    if (!scene) throw new Error("장면이 없습니다");
    const { min, max } = getBounds(scene);
    [-w / 2, 0, -d / 2].forEach((value, axis) => expect(min[axis]).toBeCloseTo(value, 3));
    [w / 2, h, d / 2].forEach((value, axis) => expect(max[axis]).toBeCloseTo(value, 3));
    for (const material of root.listMaterials()) expect([...Object.keys(PART_COLORS), "accent"]).toContain(material.getName());
  });
});

describe.each(floorplans)("도면 $fileId", ({ value: floorplan }) => {
  it("위상 계약을 지킨다", () => expect(validateFloorplan(floorplan)).toEqual([]));

  it.each(load(`layouts/${floorplan.id}`, LayoutSchema))("배치 $fileId에 충돌과 끊긴 참조가 없고 공유 이미지가 있다", ({ fileId, value }) => {
    expect(value).toMatchObject({ floorplanId: floorplan.id, presetId: fileId });
    expect(presets.map((preset) => preset.fileId)).toContain(fileId);
    expect(validateLayout(floorplan, value, assets)).toEqual([]);
    expect(existsSync(join(import.meta.dirname, `../public/og/${floorplan.id}-${fileId}.jpg`))).toBe(true);
  });
});

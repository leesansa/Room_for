import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildHome } from "@/domain/home/build-home";
import { furnishHome } from "@/domain/home/furnish-home";
import type { PlacedItem } from "@/domain/schema/placed-item";
import { FurnitureAssetSchema } from "@/domain/schema/asset";
import { type HomeDraft, HomeDraftSchema } from "@/domain/schema/home-draft";
import { validateLayout } from "@/domain/validation/validate-layout";

const folder = join(import.meta.dirname, "assets");
const assets = Object.fromEntries(readdirSync(folder).map((file) => {
  const asset = FurnitureAssetSchema.parse(JSON.parse(readFileSync(join(folder, file), "utf8")));
  return [asset.id, asset];
}));
const home = HomeDraftSchema.parse(JSON.parse(readFileSync(join(import.meta.dirname, "homes/three-room.json"), "utf8")));

function furnish(draft: HomeDraft): { items: PlacedItem[]; issues: string[] } {
  const floorplan = buildHome(draft);
  const items = furnishHome(draft, floorplan, assets);
  return { items, issues: validateLayout(floorplan, { schemaVersion: 1, floorplanId: floorplan.id, presetId: "home", items, labels: [], placements: [], clearances: [] }, assets) };
}

describe("집의 가구 배치", () => {
  it.each([80, 102, 130])("%i m²에서 안방과 거실의 핵심 가구를 겹치지 않게 놓는다", (areaSqm) => {
    const { items, issues } = furnish({ ...home, areaSqm });
    expect(issues).toEqual([]);
    expect(items.map(({ id }) => id)).toEqual(expect.arrayContaining(["bedroom-1-bed", "bedroom-1-wardrobe", "living-sofa", "living-tv"]));
  });

  it("소파와 TV가 마주 본다", () => {
    const { items } = furnish(home);
    const turnOf = (id: string): number => items.find((item) => item.id === id)?.rotationDeg ?? 0;
    expect(Math.abs(turnOf("living-sofa") - turnOf("living-tv-stand"))).toBe(180);
  });

  it("가장 넓은 침실에 문이 없으면 문이 있는 침실에 놓는다", () => {
    const { items } = furnish({ ...home, openings: home.openings.filter(({ id }) => id !== "bedroom-1-door" && id !== "dressing-passage") });
    expect(items.some(({ id }) => id.startsWith("bedroom-1-"))).toBe(false);
    expect(items.some(({ id }) => id.endsWith("-bed"))).toBe(true);
  });

  it("용도가 없는 집은 방 이름으로 짐작하고, 이름으로도 모르면 비워 둔다", () => {
    const old = { ...home, rooms: home.rooms.map((room) => ({ ...room, kind: undefined })) };
    expect(furnish(old).items).toEqual(furnish(home).items);
    expect(furnish({ ...old, rooms: old.rooms.map((room) => ({ ...room, name: "공간" })) }).items).toEqual([]);
  });

  it("고친 방 이름을 따라 안방을 고른다", () => {
    const { items } = furnish({ ...home, rooms: home.rooms.map((room) => (room.id === "bedroom-2" ? { ...room, name: "안방" } : room)) });
    expect(items.map(({ id }) => id)).toContain("bedroom-2-bed");
  });
});

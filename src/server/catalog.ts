import "server-only";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { cache } from "react";
import type { z } from "zod";
import { FurnitureAssetSchema, type ModelLicense } from "@/domain/schema/asset";
import { IdSchema } from "@/domain/schema/common";
import { FloorplanSchema } from "@/domain/schema/floorplan";
import { LayoutSchema } from "@/domain/schema/layout";
import { PresetSchema } from "@/domain/schema/preset";
import type { RoomBundle } from "@/domain/schema/room-bundle";

const CONTENT_ROOT = join(process.cwd(), "content");

export const DEFAULT_FLOORPLAN_ID = "studio-6py";
export const DEFAULT_PRESET_ID = "wfh";
/** 화면에 보이는 순서이며 첫 번째가 기본 프리셋이다 */
const PRESET_ORDER = [DEFAULT_PRESET_ID, "cat", "home-cafe"];

async function listIds(folder: string): Promise<string[]> {
  const files = await readdir(join(CONTENT_ROOT, folder));
  return files.filter((file) => file.endsWith(".json")).map((file) => file.slice(0, -".json".length));
}

async function readContent<T extends z.ZodType>(path: string, schema: T): Promise<z.infer<T>> {
  const parsed = schema.safeParse(JSON.parse(await readFile(join(CONTENT_ROOT, `${path}.json`), "utf8")));
  if (!parsed.success) throw new Error(`content/${path}.json: ${parsed.error.message}`);
  return parsed.data;
}

/** 빌드할 때 미리 만들 도면과 프리셋 조합 */
export async function listRooms(): Promise<{ floorplanId: string; presetId: string }[]> {
  const floorplanIds = await listIds("floorplans");
  const rooms = await Promise.all(floorplanIds.map(async (floorplanId) =>
    (await listIds(`layouts/${floorplanId}`)).map((presetId) => ({ floorplanId, presetId }))));
  return rooms.flat();
}

/** 같은 출처의 모델을 한 항목으로 묶는다 */
export async function listModelCredits(): Promise<{ license: ModelLicense; itemNames: string[] }[]> {
  const assets = await Promise.all((await listIds("assets")).map((id) => readContent(`assets/${id}`, FurnitureAssetSchema)));
  const credits = new Map<string, { license: ModelLicense; itemNames: string[] }>();
  for (const { name, model } of assets) {
    if (!model) continue;
    const key = JSON.stringify(model.license);
    const credit = credits.get(key) ?? { license: model.license, itemNames: [] };
    credit.itemNames.push(name);
    credits.set(key, credit);
  }
  return [...credits.values()];
}

/** 도면 하나를 보여 주는 데 필요한 데이터만 모은다. 없는 도면이면 null */
export const getRoomBundle = cache(async (floorplanId: string): Promise<RoomBundle | null> => {
  // URL에서 온 값이므로 목록에 있는 id만 경로에 쓴다
  if (!IdSchema.safeParse(floorplanId).success || !(await listIds("floorplans")).includes(floorplanId)) return null;

  const layoutIds = await listIds(`layouts/${floorplanId}`);
  const [floorplan, variants] = await Promise.all([
    readContent(`floorplans/${floorplanId}`, FloorplanSchema),
    Promise.all(PRESET_ORDER.filter((id) => layoutIds.includes(id)).map(async (id) => ({
      preset: await readContent(`presets/${id}`, PresetSchema),
      layout: await readContent(`layouts/${floorplanId}/${id}`, LayoutSchema),
    }))),
  ]);
  const [first, ...rest] = variants;
  if (!first) throw new Error(`배치가 하나도 없습니다: ${floorplanId}`);

  const items = [...floorplan.fixtures, ...variants.flatMap(({ layout }) => layout.items)];
  const assetIds = [...new Set(items.map((item) => item.assetId))];
  const assets = await Promise.all(assetIds.map(async (id) => [id, await readContent(`assets/${id}`, FurnitureAssetSchema)] as const));
  return { floorplan, variants: [first, ...rest], assets: Object.fromEntries(assets) };
});

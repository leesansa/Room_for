import "server-only";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { cache } from "react";
import type { z } from "zod";
import { FurnitureAssetSchema, type ModelLicense } from "@/domain/schema/asset";
import { IdSchema } from "@/domain/schema/common";
import { FloorplanSchema } from "@/domain/schema/floorplan";
import { HomeDraftSchema, type HomeDraft } from "@/domain/schema/home-draft";
import { LayoutSchema } from "@/domain/schema/layout";
import { type Preset, PresetSchema } from "@/domain/schema/preset";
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

export const listHomeIds = (): Promise<string[]> => listIds("homes");

export async function getHomeDraft(homeId: string): Promise<HomeDraft | null> {
  // URL에서 온 값이므로 목록에 있는 id만 경로에 쓴다
  return (await listHomeIds()).includes(homeId) ? readContent(`homes/${homeId}`, HomeDraftSchema) : null;
}

/** 빌드할 때 미리 만들 도면과 프리셋 조합 */
export async function listRooms(): Promise<{ floorplanId: string; presetId: string }[]> {
  const floorplanIds = await listIds("floorplans");
  const rooms = await Promise.all(floorplanIds.map(async (floorplanId) =>
    (await listIds(`layouts/${floorplanId}`)).map((presetId) => ({ floorplanId, presetId }))));
  return rooms.flat();
}

const readAssets = async (ids: readonly string[]): Promise<RoomBundle["assets"]> =>
  Object.fromEntries(await Promise.all(ids.map(async (id) => [id, await readContent(`assets/${id}`, FurnitureAssetSchema)] as const)));

/** 배치 계산이 고를 수 있는 가구 전체 */
export const getFurnitureAssets = cache(async (): Promise<RoomBundle["assets"]> => readAssets(await listIds("assets")));

/** 치수를 입력해 만드는 방에 필요한 프리셋과 가구 전체 */
export const getCustomRoomKit = cache(async (): Promise<{ presets: Preset[]; assets: RoomBundle["assets"] }> => {
  const [presets, assets] = await Promise.all([
    Promise.all(PRESET_ORDER.map((id) => readContent(`presets/${id}`, PresetSchema))),
    getFurnitureAssets(),
  ]);
  return { presets, assets };
});

/** 같은 출처의 모델을 한 항목으로 묶는다 */
export async function listModelCredits(): Promise<{ license: ModelLicense; itemNames: string[] }[]> {
  const assets = Object.values(await getFurnitureAssets());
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
  return { floorplan, variants: [first, ...rest], assets: await readAssets(assetIds) };
});

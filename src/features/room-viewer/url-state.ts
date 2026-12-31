import type { RoomVariant } from "@/domain/schema/room-bundle";

/** 예전 주소에서 프리셋을 담던 쿼리 이름 */
const LEGACY_PRESET_PARAM = "preset";

type Variants = readonly [RoomVariant, ...RoomVariant[]];
export type RawQuery = Readonly<Record<string, string | string[] | undefined>>;

const resolveVariant = (presetId: string | undefined, variants: Variants): RoomVariant =>
  variants.find(({ preset }) => preset.id === presetId) ?? variants[0];

/** 예전 쿼리를 프리셋 주소로 바꾼다. 잘못된 값은 기본 프리셋으로 열고 utm 같은 다른 쿼리는 남긴다 */
export function buildRoomPath(floorplanId: string, variants: Variants, raw: RawQuery): string {
  const { preset } = resolveVariant([raw[LEGACY_PRESET_PARAM]].flat()[0], variants);
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(raw)) {
    if (key === LEGACY_PRESET_PARAM || value === undefined) continue;
    for (const entry of [value].flat()) query.append(key, entry);
  }
  return `/rooms/${floorplanId}/${preset.id}${query.size > 0 ? `?${query}` : ""}`;
}

/** 서버 메타데이터와 클라이언트의 탭 제목이 같은 문구를 쓴다 */
export const buildPageTitle = (presetTitle: string, floorplanName: string): string =>
  `Room For ${presetTitle} | ${floorplanName}`;

/** 방 주소의 마지막 경로에서 프리셋을 고른다 */
export const resolveVariantFromUrl = (href: string, variants: Variants): RoomVariant =>
  resolveVariant(new URL(href).pathname.split("/").at(-1), variants);

/** utm 같은 쿼리는 그대로 두고 방 주소의 프리셋만 바꾼다 */
export function buildPresetUrl(href: string, presetId: string): string {
  const url = new URL(href);
  url.pathname = url.pathname.replace(/[^/]*$/, presetId);
  return url.toString();
}

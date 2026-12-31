import type { RoomVariant } from "@/domain/schema/room-bundle";

const PRESET_PARAM = "preset";

type RawQuery = Readonly<Record<string, string | string[] | undefined>>;

/** 잘못된 쿼리는 오류로 만들지 않고 기본 프리셋으로 연다 */
export function resolveVariant(raw: RawQuery, variants: readonly [RoomVariant, ...RoomVariant[]]): RoomVariant {
  const value = raw[PRESET_PARAM];
  const presetId = Array.isArray(value) ? value[0] : value;
  return variants.find(({ preset }) => preset.id === presetId) ?? variants[0];
}

/** 서버 메타데이터와 클라이언트의 탭 제목이 같은 문구를 쓴다 */
export const buildPageTitle = (presetTitle: string, floorplanName: string): string =>
  `Room For ${presetTitle} | ${floorplanName}`;

/** 주소 문자열에서 프리셋을 고른다 */
export const resolveVariantFromUrl = (href: string, variants: readonly [RoomVariant, ...RoomVariant[]]): RoomVariant =>
  resolveVariant({ [PRESET_PARAM]: new URL(href).searchParams.get(PRESET_PARAM) ?? undefined }, variants);

/** utm 같은 다른 쿼리는 그대로 두고 프리셋만 바꾼 주소를 만든다 */
export function buildPresetUrl(href: string, presetId: string): string {
  const url = new URL(href);
  url.searchParams.set(PRESET_PARAM, presetId);
  return url.toString();
}

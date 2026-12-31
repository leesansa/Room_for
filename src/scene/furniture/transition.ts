import type { ResolvedItem } from "@/domain/placement/resolve-items";

/** 같은 자리 이름이라도 에셋이 다르면 이동이 아니라 교체다 */
export const getItemKey = ({ id, asset }: ResolvedItem): string => `${id}:${asset.id}`;

export type FurnitureScene = {
  items: readonly ResolvedItem[];
  /** 배치에서 빠졌지만 아직 사라지는 중인 가구 */
  leaving: readonly ResolvedItem[];
  /** 첫 화면의 가구는 등장 효과 없이 바로 보인다 */
  isFirst: boolean;
};

/** 도중에 다시 바뀌어도 최신 배치만 남는다. 사라지던 가구가 새 배치에 있으면 되돌아온다 */
export function switchItems(scene: FurnitureScene, items: readonly ResolvedItem[]): FurnitureScene {
  const keys = new Set(items.map(getItemKey));
  return {
    items,
    leaving: [...scene.leaving, ...scene.items].filter((item) => !keys.has(getItemKey(item))),
    isFirst: false,
  };
}

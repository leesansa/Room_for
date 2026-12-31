import type { ResolvedItem } from "@/domain/placement/resolve-items";

const toCm = (meters: number): number => Math.round(meters * 1000) / 10;

type ItemInspectorProps = {
  items: readonly ResolvedItem[];
  selectedId: string | null;
  onSelect: (itemId: string | null) => void;
};

/** 3D를 누를 수 없는 키보드와 스크린리더 사용자도 같은 정보를 고를 수 있게 목록을 함께 둔다.
 * 좁은 화면에서는 누른 가구를 가리지 않도록 3D 아래에 둔다 */
export function ItemInspector({ items, selectedId, onSelect }: ItemInspectorProps) {
  const selected = items.find(({ id }) => id === selectedId);

  return (
    <div className="flex min-h-16 items-center gap-3 px-3 lg:absolute lg:bottom-5 lg:left-5 lg:block lg:min-h-0 lg:rounded-lg lg:border-2 lg:border-accent lg:bg-surface lg:px-0">
      <select
        aria-label="치수를 볼 가구"
        value={selected?.id ?? ""}
        onChange={(event) => onSelect(event.target.value || null)}
        className="min-h-11 min-w-0 flex-1 cursor-pointer rounded-lg border-2 border-accent bg-surface px-2 font-bold lg:w-full lg:border-0 lg:px-2.5"
      >
        <option value="">가구 치수 보기</option>
        {items.map(({ id, asset }) => <option key={id} value={id}>{asset.name}</option>)}
      </select>
      <div role="status">
        {!selected && <p className="text-sm lg:hidden">가구를 누르거나 골라 보세요</p>}
        {selected && (
          <>
            <p className="sr-only">{selected.asset.name}</p>
            <dl className="grid grid-cols-3 gap-3 lg:border-t lg:border-line lg:px-3.5 lg:py-2">
              {([["가로", "w"], ["깊이", "d"], ["높이", "h"]] as const).map(([label, axis]) => (
                <div key={axis}>
                  <dt className="text-sm">{label}</dt>
                  <dd className="font-bold whitespace-nowrap">{toCm(selected.asset.dimensions[axis])} cm</dd>
                </div>
              ))}
            </dl>
          </>
        )}
      </div>
    </div>
  );
}

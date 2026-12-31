"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { useStore } from "zustand";
import { measureClearances } from "@/domain/placement/clearance";
import { resolveItems } from "@/domain/placement/resolve-items";
import type { RoomBundle } from "@/domain/schema/room-bundle";
import { FloorplanSvg } from "./components/floorplan-svg";
import { ItemInspector } from "./components/item-inspector";
import { PlacementList } from "./components/placement-list";
import { PresetSwitcher } from "./components/preset-switcher";
import { RoomInfoBar } from "./components/room-info-bar";
import { RoomStage } from "./components/room-stage";
import { ShareButton } from "./components/share-button";
import { buildPageTitle, buildPresetUrl, resolveVariantFromUrl } from "./url-state";
import { createViewerStore } from "./viewer-store";

type RoomViewerProps = {
  bundle: RoomBundle;
  initial: { presetId: string };
  /** 도면 위에 놓는 영역. 없으면 치수 입력 화면으로 가는 링크를 보여 준다 */
  renderPanel?: (presetId: string) => ReactNode;
};

export function RoomViewer({ bundle, initial, renderPanel }: RoomViewerProps) {
  const { floorplan, variants, assets } = bundle;
  const [store] = useState(() => createViewerStore(initial.presetId));
  const presetId = useStore(store, (state) => state.presetId);
  const selectPreset = useStore(store, (state) => state.selectPreset);
  const selectedItemId = useStore(store, (state) => state.selectedItemId);
  const selectItem = useStore(store, (state) => state.selectItem);
  const variant = variants.find(({ preset }) => preset.id === presetId) ?? variants[0];
  const { preset, layout } = variant;

  // 뒤로 가기처럼 밖에서 주소가 바뀌면 따라간다. pathname은 늦게 갱신되어
  // 연속 선택을 되돌릴 수 있으므로 신호로만 쓰고 값은 현재 주소에서 읽는다
  const pathname = usePathname();
  useEffect(() => {
    const { preset: linked } = resolveVariantFromUrl(window.location.href, variants);
    store.getState().selectPreset(linked.id);
  }, [store, variants, pathname]);

  useEffect(() => store.subscribe((state, previous) => {
    // 프리셋을 비교할 때마다 뒤로 가기 기록이 쌓이지 않게 한다
    if (state.presetId !== previous.presetId) {
      window.history.replaceState(null, "", buildPresetUrl(window.location.href, state.presetId));
    }
  }), [store]);

  useEffect(() => {
    document.title = buildPageTitle(preset.title, floorplan.name);
  }, [preset, floorplan]);

  const items = useMemo(
    () => resolveItems(floorplan, [...floorplan.fixtures, ...layout.items], assets),
    [floorplan, layout, assets],
  );
  const clearances = useMemo(() => measureClearances(items, layout.clearances), [items, layout]);
  const planLabel = `${floorplan.name} 2D 도면, ${preset.title} 배치`;

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex flex-wrap items-center justify-between border-b border-line lg:h-[5.875rem] lg:flex-nowrap lg:px-12">
        <Link href="/" className="px-4 py-3 text-[1.75rem] font-extrabold tracking-tight lg:p-0 lg:text-[2.75rem]">Room For</Link>
        <div className="order-3 w-full border-t border-line px-3 py-2.5 lg:order-none lg:w-auto lg:border-0 lg:p-0">
          <PresetSwitcher presets={variants.map((candidate) => candidate.preset)} selectedId={preset.id} onSelect={selectPreset} />
        </div>
        <div className="pr-3 lg:p-0">
          <ShareButton title={`Room For ${preset.title}`} presetId={preset.id} />
        </div>
      </header>
      <main className="flex-1 lg:grid lg:grid-cols-[33%_1fr] lg:grid-rows-[auto_auto_1fr]">
        <div className="px-4 py-3 lg:px-12 lg:pt-9 lg:pb-7">
          <h1 className="flex items-baseline gap-3 text-[2.25rem] leading-tight font-black tracking-tight lg:flex-col lg:gap-0 lg:text-[4.5rem]">
            {preset.title}
            <span className="text-xl font-bold tracking-normal lg:text-[2.5rem]">{floorplan.name}</span>
          </h1>
          <Link href="/homes/mine" className="mt-3 flex min-h-12 items-center justify-center rounded-lg bg-accent px-4 text-center font-bold text-surface transition-opacity hover:opacity-85 lg:mt-5 lg:min-h-14 lg:text-lg">
            도면으로 우리 집 만들기
          </Link>
        </div>
        <div className="lg:sticky lg:top-0 lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:flex lg:h-[calc(100dvh-5.875rem)] lg:min-h-[36rem] lg:flex-col">
          <div className="relative lg:min-h-0 lg:flex-1">
            <div className="stage-grid relative aspect-[1.25] overflow-hidden lg:aspect-auto lg:h-full">
              <RoomStage floorplan={floorplan} variant={variant} items={items} clearances={clearances} planLabel={planLabel} selectedItemId={selectedItemId} onSelectItem={selectItem} />
            </div>
            <ItemInspector items={items} selectedId={selectedItemId} onSelect={selectItem} />
          </div>
          <RoomInfoBar floorplan={floorplan} />
        </div>
        <div className="px-4 pt-6 lg:px-8 lg:pt-0 xl:px-10">
          {renderPanel ? renderPanel(preset.id) : (
            <Link href={`/custom/${preset.id}`} className="mb-6 flex min-h-12 items-center justify-center rounded-lg border-2 border-accent px-4 font-bold transition-colors hover:bg-surface-muted lg:mx-4 xl:mx-2">
              내 방 크기로 꾸며 보기
            </Link>
          )}
          <FloorplanSvg floorplan={floorplan} items={items} clearances={clearances} selectedItemId={selectedItemId} label={planLabel} className="mx-auto block w-full max-w-md lg:max-w-none" />
        </div>
        <div className="px-4 pt-8 pb-10 lg:px-12">
          <PlacementList placements={layout.placements} clearances={clearances} />
          <p className="mt-4 flex flex-wrap gap-x-6">
            <Link href="/homes/three-room" className="inline-flex min-h-11 items-center underline underline-offset-4">방 3개 아파트 보기</Link>
            <Link href="/credits" className="inline-flex min-h-11 items-center underline underline-offset-4">가구 모델 출처</Link>
          </p>
        </div>
      </main>
      <p role="status" className="sr-only">{preset.title} 배치를 보고 있어요</p>
    </div>
  );
}

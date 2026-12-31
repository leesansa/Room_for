"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo, useState } from "react";
import { buildHome } from "@/domain/home/build-home";
import { AREA_RANGE, changeAreaBasis, isValidHome, toCmDraft } from "@/domain/home/edit-home";
import { measureRoom, type RoomSize } from "@/domain/home/room-size";
import type { ResolvedItem } from "@/domain/placement/resolve-items";
import type { HomeDraft } from "@/domain/schema/home-draft";
import type { RoomBundle } from "@/domain/schema/room-bundle";
import { CommitInput } from "./components/commit-input";
import { FloorplanSvg } from "./components/floorplan-svg";
import { HomePlanEditor } from "./components/home-plan-editor";
import { StageFrame } from "./components/stage-frame";
import { useFurniture } from "./use-furniture";
import { useHomeDraft } from "./use-home-draft";

const HomeCanvas = dynamic(() => import("./home-canvas").then((module) => module.HomeCanvas), { ssr: false });

const NO_ITEMS: readonly ResolvedItem[] = [];
const LINK_CLASS = "inline-flex min-h-11 items-center underline underline-offset-4";
const BUTTON_CLASS = "min-h-11 rounded-lg border-2 border-accent px-4 font-bold transition-colors disabled:cursor-default disabled:opacity-40";
const BASIS_NAMES = { inner: "전용면적", outer: "바깥벽 포함" } as const;
const formatArea = (areaSqm: number): string => String(Math.round(areaSqm * 10) / 10);
const toCm = (meters: number): number => Math.round(meters * 100);
const describeSize = ({ inner, areaSqm }: RoomSize): string =>
  `${inner ? `${toCm(inner.width)} × ${toCm(inner.depth)} cm, ` : ""}${areaSqm.toFixed(1)} m²`;

function describeFurniture(status: "arranging" | "ready" | "failed", count: number): string {
  if (status === "arranging") return "가구를 놓고 있어요.";
  if (status === "failed") return "이 브라우저에서 가구를 놓지 못했어요.";
  return count > 0 ? "침실과 거실에 가구를 놓았어요. 벽과 문을 고치면 다시 놓아요." : "문이 있는 침실이나 거실을 찾지 못해 비워 두었어요. 방 이름과 문을 확인해 주세요.";
}

type HomeViewerProps = {
  source: HomeDraft;
  assets: RoomBundle["assets"];
  /** 도면을 읽은 직후에 알릴 내용 */
  notice?: string | undefined;
  /** 직접 올린 집이면 다른 도면으로 바꿀 수 있다 */
  onReplace?: () => void;
};

export function HomeViewer({ source: original, assets, notice, onReplace }: HomeViewerProps) {
  const { draft, isSaved, commit, undo, reset } = useHomeDraft(original);
  const [preview, setPreview] = useState<HomeDraft | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [areaError, setAreaError] = useState("");
  const shown = preview ?? draft;
  const { areaSqm, areaBasis, source } = shown;
  const floorplan = useMemo(() => buildHome(shown), [shown]);
  const rooms = useMemo(() => floorplan.rooms.map((room) => measureRoom(floorplan, room)), [floorplan]);
  const [isFurnished, setIsFurnished] = useState(true);
  const furniture = useFurniture(draft, assets);
  const items = isFurnished ? furniture.items : NO_ITEMS;
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const selected = rooms.find(({ id }) => id === selectedRoomId);
  const plan = { floorplan, items, clearances: [], selectedItemId: null, roomLabels: rooms, label: `${floorplan.name} 2D 도면` };

  const handleArea = (text: string): boolean => {
    const next = Number(text);
    const resized = next >= AREA_RANGE[0] && next <= AREA_RANGE[1] ? toCmDraft({ ...draft, areaSqm: next }) : null;
    const isAccepted = resized !== null && isValidHome(resized);
    setAreaError(isAccepted ? "" : `${AREA_RANGE.join("~")} m² 사이로 적어 주세요. 너무 작으면 문과 벽이 들어가지 않아요.`);
    if (isAccepted) commit(resized);
    return isAccepted;
  };
  const handleRename = (roomId: string, name: string): boolean => {
    commit({ ...draft, rooms: draft.rooms.map((room) => (room.id === roomId ? { ...room, name } : room)) });
    return true;
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between border-b border-line px-4 lg:h-[5.875rem] lg:px-12">
        <Link href="/" className="py-3 text-[1.75rem] font-extrabold tracking-tight lg:text-[2.75rem]">Room For</Link>
        <Link href="/" className={LINK_CLASS}>원룸 보러 가기</Link>
      </header>
      <main className="flex-1 lg:grid lg:grid-cols-[33%_1fr] lg:grid-rows-[auto_1fr]">
        <div className="px-4 py-3 lg:px-12 lg:pt-9 lg:pb-7">
          <h1 className="text-[2.25rem] leading-tight font-black tracking-tight lg:text-[3rem]">{floorplan.name}</h1>
          {!isEditing && (
            <>
              <p className="mt-1">면적 {formatArea(areaSqm)} m² ({BASIS_NAMES[areaBasis]})</p>
              {notice && <p className="mt-3 rounded-lg bg-surface-muted p-3">{notice}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => setIsEditing(true)} className={`${BUTTON_CLASS} hover:bg-surface-muted`}>벽과 문 고치기</button>
                {onReplace && <button type="button" onClick={onReplace} className={`${BUTTON_CLASS} hover:bg-surface-muted`}>다른 도면 올리기</button>}
              </div>
              <label className="mt-2 flex min-h-11 w-fit cursor-pointer items-center gap-2 font-bold">
                <input type="checkbox" checked={isFurnished} onChange={({ target }) => setIsFurnished(target.checked)} className="size-5 accent-accent" />
                가구 보기
              </label>
              {isFurnished && <p aria-live="polite" className="text-sm">{describeFurniture(furniture.status, furniture.items.length)}</p>}
            </>
          )}
          {isEditing && (
            <div className="mt-2">
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-2 font-bold">
                  면적 (m²)
                  <CommitInput inputMode="decimal" value={formatArea(areaSqm)} onCommit={handleArea} className="w-20" />
                </label>
                <select
                  aria-label="면적 기준"
                  value={areaBasis}
                  onChange={({ target }) => commit(changeAreaBasis(draft, target.value === "inner" ? "inner" : "outer"))}
                  className="min-h-11 rounded-lg border-2 border-accent bg-surface px-2 font-bold"
                >
                  {Object.entries(BASIS_NAMES).map(([basis, name]) => <option key={basis} value={basis}>{name}</option>)}
                </select>
              </div>
              <p role="status" className="mt-1 text-sm">{areaError || "면적을 고치면 집 전체가 그 크기에 맞게 바뀌어요."}</p>
            </div>
          )}
        </div>
        <div className="lg:sticky lg:top-0 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:h-[calc(100dvh-5.875rem)] lg:min-h-[36rem]">
          <div className="stage-grid relative aspect-square overflow-hidden sm:aspect-[1.25] lg:aspect-auto lg:h-full">
            <StageFrame
              fallback={<FloorplanSvg {...plan} className="min-h-0 w-full max-w-2xl flex-1" />}
              renderCanvas={(stage) => (
                <HomeCanvas {...stage} floorplan={floorplan} rooms={rooms} items={items} selectedRoomId={selectedRoomId} onSelectRoom={setSelectedRoomId} />
              )}
            >
              {selected && (
                <button type="button" onClick={() => setSelectedRoomId(null)} className="absolute bottom-3 left-3 min-h-11 rounded-lg border-2 border-accent bg-surface px-4 font-bold transition-colors hover:bg-surface-muted lg:bottom-5 lg:left-5">
                  집 전체 보기
                </button>
              )}
            </StageFrame>
          </div>
        </div>
        <div className="px-4 pt-6 pb-10 lg:px-12 lg:pt-0">
          {isEditing && (
            <div className="mb-8">
              <HomePlanEditor draft={shown} floorplan={floorplan} rooms={rooms} onPreview={setPreview} onCommit={commit}>
                <button type="button" disabled={!undo} onClick={() => undo?.()} className={`${BUTTON_CLASS} hover:bg-surface-muted`}>되돌리기</button>
                <button type="button" onClick={reset} className={`${BUTTON_CLASS} hover:bg-surface-muted`}>처음 도면으로</button>
                <button type="button" onClick={() => setIsEditing(false)} className={`${BUTTON_CLASS} bg-accent text-surface`}>다 고쳤어요</button>
              </HomePlanEditor>
              <p className="mt-2 text-sm">{isSaved ? "고친 내용은 이 브라우저에만 저장돼요." : "이 브라우저에 저장하지 못했어요. 페이지를 닫으면 고친 내용이 사라져요."}</p>
            </div>
          )}
          <h2 className="text-xl font-bold">방 크기</h2>
          <p className="mt-1 text-sm">{isEditing ? "방 이름을 고칠 수 있어요." : "방을 고르면 3D에서 크게 보여요."} 가로 × 세로는 벽 안쪽 길이예요.</p>
          <ul className="mt-3 border-t border-line">
            {rooms.map((room) => (
              <li key={room.id} className="border-b border-line">
                {isEditing ? (
                  <div className="flex min-h-14 items-center justify-between gap-3">
                    <CommitInput aria-label={`${room.name} 이름`} maxLength={12} value={room.name} onCommit={(name) => handleRename(room.id, name)} className="w-32 min-w-0" />
                    <span className="text-right">{describeSize(room)}</span>
                  </div>
                ) : <button
                  type="button"
                  aria-pressed={room.id === selectedRoomId}
                  onClick={() => setSelectedRoomId(room.id === selectedRoomId ? null : room.id)}
                  className="flex min-h-12 w-full items-center justify-between gap-3 px-2 text-left transition-colors hover:bg-surface-muted aria-pressed:bg-accent aria-pressed:text-surface"
                >
                  <span className="font-bold whitespace-nowrap">{room.name}</span>
                  <span className="text-right">{describeSize(room)}</span>
                </button>}
              </li>
            ))}
          </ul>
          {!isEditing && <FloorplanSvg {...plan} className="mx-auto mt-8 block w-full max-w-md lg:max-w-none" />}
          {source && <p className="mt-6 text-sm">
            {source.author}의 <a href={source.url} className="underline underline-offset-4">{source.title}</a> 도면을 읽어 벽을 단순하게 바꾸고 3D로 만들었어요.
            원본과 이 집의 도면은 <a href={source.licenseUrl} className="underline underline-offset-4">{source.licenseName}</a> 라이선스를 따라요.
          </p>}
        </div>
      </main>
      <p role="status" className="sr-only">{selected ? `${selected.name}, ${describeSize(selected)}` : "집 전체를 보고 있어요"}</p>
    </div>
  );
}

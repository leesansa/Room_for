"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo, useState } from "react";
import { measureRoom, type RoomSize } from "@/domain/home/room-size";
import type { Floorplan } from "@/domain/schema/floorplan";
import type { HomeDraft } from "@/domain/schema/home-draft";
import { FloorplanSvg } from "./components/floorplan-svg";
import { StageFrame } from "./components/stage-frame";

const HomeCanvas = dynamic(() => import("./home-canvas").then((module) => module.HomeCanvas), { ssr: false });

const LINK_CLASS = "inline-flex min-h-11 items-center underline underline-offset-4";
const toCm = (meters: number): number => Math.round(meters * 100);
const describeSize = ({ inner, areaSqm }: RoomSize): string =>
  `${inner ? `${toCm(inner.width)} × ${toCm(inner.depth)} cm, ` : ""}${areaSqm.toFixed(1)} m²`;

type HomeViewerProps = { floorplan: Floorplan; draft: Pick<HomeDraft, "areaSqm" | "areaBasis" | "source"> };

export function HomeViewer({ floorplan, draft: { areaSqm, areaBasis, source } }: HomeViewerProps) {
  const rooms = useMemo(() => floorplan.rooms.map((room) => measureRoom(floorplan, room)), [floorplan]);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const selected = rooms.find(({ id }) => id === selectedRoomId);
  const plan = { floorplan, items: [], clearances: [], selectedItemId: null, roomLabels: rooms, label: `${floorplan.name} 2D 도면` };

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between border-b border-line px-4 lg:h-[5.875rem] lg:px-12">
        <p className="py-3 text-[1.75rem] font-extrabold tracking-tight lg:text-[2.75rem]">Room For</p>
        <Link href="/" className={LINK_CLASS}>원룸 보러 가기</Link>
      </header>
      <main className="flex-1 lg:grid lg:grid-cols-[33%_1fr] lg:grid-rows-[auto_1fr]">
        <div className="px-4 py-3 lg:px-12 lg:pt-9 lg:pb-7">
          <h1 className="text-[2.25rem] leading-tight font-black tracking-tight lg:text-[3rem]">{floorplan.name}</h1>
          <p className="mt-1">면적 {areaSqm} m² ({areaBasis === "outer" ? "바깥벽 포함" : "전용면적"}), 가구 없는 집</p>
        </div>
        <div className="lg:sticky lg:top-0 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:h-[calc(100dvh-5.875rem)] lg:min-h-[36rem]">
          <div className="stage-grid relative aspect-square overflow-hidden sm:aspect-[1.25] lg:aspect-auto lg:h-full">
            <StageFrame
              fallback={<FloorplanSvg {...plan} className="min-h-0 w-full max-w-2xl flex-1" />}
              renderCanvas={(stage) => (
                <HomeCanvas {...stage} floorplan={floorplan} rooms={rooms} selectedRoomId={selectedRoomId} onSelectRoom={setSelectedRoomId} />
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
          <h2 className="text-xl font-bold">방 크기</h2>
          <p className="mt-1 text-sm">방을 고르면 3D에서 크게 보여요. 가로 × 세로는 벽 안쪽 길이예요.</p>
          <ul className="mt-3 border-t border-line">
            {rooms.map((room) => (
              <li key={room.id} className="border-b border-line">
                <button
                  type="button"
                  aria-pressed={room.id === selectedRoomId}
                  onClick={() => setSelectedRoomId(room.id === selectedRoomId ? null : room.id)}
                  className="flex min-h-12 w-full items-center justify-between gap-3 px-2 text-left transition-colors hover:bg-surface-muted aria-pressed:bg-accent aria-pressed:text-surface"
                >
                  <span className="font-bold whitespace-nowrap">{room.name}</span>
                  <span className="text-right">{describeSize(room)}</span>
                </button>
              </li>
            ))}
          </ul>
          <FloorplanSvg {...plan} className="mx-auto mt-8 block w-full max-w-md lg:max-w-none" />
          <p className="mt-6 text-sm">
            {source.author}의 <a href={source.url} className="underline underline-offset-4">{source.title}</a> 도면을 읽어 벽을 단순하게 바꾸고 3D로 만들었어요.
            원본과 이 집의 도면은 <a href={source.licenseUrl} className="underline underline-offset-4">{source.licenseName}</a> 라이선스를 따라요.
          </p>
        </div>
      </main>
      <p role="status" className="sr-only">{selected ? `${selected.name}, ${describeSize(selected)}` : "집 전체를 보고 있어요"}</p>
    </div>
  );
}

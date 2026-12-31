"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import type { RepairedHome } from "@/domain/home/repair-reading";
import type { HomeDraft } from "@/domain/schema/home-draft";
import type { RoomBundle } from "@/domain/schema/room-bundle";
import { MY_HOME_ID, PlanUploadForm } from "./components/plan-upload-form";
import { HomeViewer } from "./home-viewer";
import { clearStoredHome, parseStored, readStored, subscribeNothing, writeStored } from "./use-home-draft";

/** AI가 읽은 처음 도면. 고친 내용은 HomeViewer가 따로 저장한다 */
const ORIGINAL_ID = `${MY_HOME_ID}:original`;

function describeResult({ draft, droppedRooms, droppedOpenings }: RepairedHome): string {
  const dropped = [
    droppedRooms.length > 0 && `방 ${droppedRooms.join(", ")}`,
    droppedOpenings > 0 && `문과 창문 ${droppedOpenings}개`,
  ].filter(Boolean).join(", ");
  return `AI가 읽은 초안이에요. 도면과 비교하고 틀린 곳은 고쳐 주세요.${draft.extensionArea ? " 확장한 발코니는 전용면적에 넣지 않고 크기를 정했어요." : ""}${dropped ? ` 놓을 자리를 찾지 못해 뺀 것: ${dropped}.` : ""}`;
}

export function MyHome({ isReady, assets }: { isReady: boolean; assets: RoomBundle["assets"] }) {
  // 서버에서는 저장된 집이 있는지 알 수 없다
  const storedText = useSyncExternalStore(subscribeNothing, () => readStored(ORIGINAL_ID) ?? "", () => null);
  const stored = useMemo(() => parseStored(storedText, MY_HOME_ID), [storedText]);
  const [made, setMade] = useState<{ draft: HomeDraft; notice: string; count: number } | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const home = made?.draft ?? stored;

  const handleMade = (result: RepairedHome): void => {
    clearStoredHome(MY_HOME_ID);
    writeStored(ORIGINAL_ID, result.draft);
    setMade({ draft: result.draft, notice: describeResult(result), count: (made?.count ?? 0) + 1 });
    setIsUploading(false);
  };

  if (home && !isUploading) {
    return <HomeViewer key={made?.count ?? 0} source={home} assets={assets} notice={made?.notice} onReplace={() => setIsUploading(true)} />;
  }
  return (
    <main className="mx-auto min-h-dvh max-w-xl px-4 py-8">
      <Link href="/" className="inline-flex min-h-11 items-center underline underline-offset-4">방 보러 가기</Link>
      <h1 className="mt-2 text-[2.25rem] leading-tight font-black tracking-tight">도면으로 우리 집 만들기</h1>
      <p className="mt-2">평면도와 전용면적을 넣으면 3D 집을 만들고 침실과 거실에 가구를 놓아 드려요. 틀린 벽과 문은 바로 고칠 수 있어요.</p>
      {storedText !== null && <PlanUploadForm isReady={isReady} hasHome={home !== null} onMade={handleMade} />}
      {home && <button type="button" onClick={() => setIsUploading(false)} className="mt-4 min-h-11 underline underline-offset-4">지금 집으로 돌아가기</button>}
    </main>
  );
}

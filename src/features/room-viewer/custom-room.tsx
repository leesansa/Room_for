"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { mirrorRoom } from "@/domain/custom-room/mirror";
import { parseSizeQuery, type RoomSizeCm, toStudioSize, writeSizeQuery } from "@/domain/custom-room/size-query";
import { buildStudioFloorplan } from "@/domain/custom-room/studio";
import type { Floorplan } from "@/domain/schema/floorplan";
import type { Preset } from "@/domain/schema/preset";
import type { RoomBundle, RoomVariant } from "@/domain/schema/room-bundle";
import type { ArrangeRequest, ArrangeResponse } from "./arrange.worker";
import { RoomSizeForm } from "./components/room-size-form";
import { RoomViewer } from "./room-viewer";

/** 슬라이더를 끄는 동안 매번 계산하지 않도록 멈출 때까지 기다린다 */
const SETTLE_MS = 300;

type CustomRoomProps = { presets: readonly Preset[]; assets: RoomBundle["assets"]; initialPresetId: string };
type Plan = { floorplan: Floorplan; variants: RoomBundle["variants"]; missingNames: Record<string, string[]> };

export function CustomRoom({ presets, assets, initialPresetId }: CustomRoomProps) {
  const query = useSearchParams();
  const [initial] = useState(() => parseSizeQuery(new URLSearchParams(query)));
  const [size, setSize] = useState(initial.size);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [status, setStatus] = useState<"arranging" | "ready" | "failed">("arranging");

  const handleChange = (next: RoomSizeCm): void => {
    setSize(next);
    setStatus("arranging");
  };

  useEffect(() => {
    const floorplan = buildStudioFloorplan(toStudioSize(size));
    let cancel = (): void => undefined;
    const timer = setTimeout(() => {
      window.history.replaceState(null, "", writeSizeQuery(window.location.href, size));
      const job = arrangeAll(floorplan, size.isMirrored, presets, assets);
      cancel = job.cancel;
      job.result.then((next) => {
        setPlan(next);
        setStatus("ready");
      }, () => setStatus("failed"));
    }, SETTLE_MS);
    return () => {
      clearTimeout(timer);
      cancel();
    };
  }, [size, presets, assets]);

  const bundle = useMemo(() => plan && { floorplan: plan.floorplan, variants: plan.variants, assets }, [plan, assets]);

  if (!bundle || !plan) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-5 p-6 text-center">
        <p role="status" className="font-bold">{status === "failed" ? "이 브라우저에서 방을 만들지 못했어요" : "방을 만들고 있어요"}</p>
        {status === "failed" && <Link href="/" className="flex min-h-11 items-center rounded-lg bg-accent px-5 font-bold text-surface">예시 방 보러 가기</Link>}
      </main>
    );
  }
  return (
    <RoomViewer
      bundle={bundle}
      initial={{ presetId: initialPresetId }}
      renderPanel={(presetId) => (
        <RoomSizeForm
          size={size}
          onChange={handleChange}
          status={status}
          isLinkRejected={initial.isRejected && size === initial.size}
          missingNames={plan.missingNames[presetId] ?? []}
          exampleHref={`/rooms/studio-6py/${presetId}`}
        />
      )}
    />
  );
}

/** 휴대폰에서 몇 초 걸릴 수 있어 화면을 멈추지 않게 프리셋마다 워커에서 계산한다 */
function arrangeAll(floorplan: Floorplan, isMirrored: boolean, presets: readonly Preset[], assets: RoomBundle["assets"]): { result: Promise<Plan>; cancel: () => void } {
  const workers: Worker[] = [];
  const arrange = (presetId: string): Promise<ArrangeResponse> => new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./arrange.worker.ts", import.meta.url), { type: "module" });
    workers.push(worker);
    worker.addEventListener("message", ({ data }: MessageEvent<ArrangeResponse>) => {
      worker.terminate();
      resolve(data);
    });
    worker.addEventListener("error", reject);
    worker.postMessage({ floorplan, presetId, assets } satisfies ArrangeRequest);
  });
  const run = async (): Promise<Plan> => {
    const arranged = await Promise.all(presets.map(async (preset) => ({ preset, ...await arrange(preset.id) })));
    const plain = { floorplan, layouts: arranged.map(({ layout }) => layout) };
    const room = isMirrored ? mirrorRoom(plain.floorplan, plain.layouts) : plain;
    const [first, ...rest] = arranged.map(({ preset, layout }, i): RoomVariant => ({ preset, layout: room.layouts[i] ?? layout }));
    if (!first) throw new Error("프리셋이 없습니다");
    return {
      floorplan: room.floorplan,
      variants: [first, ...rest],
      missingNames: Object.fromEntries(arranged.map(({ preset, missingAssetIds }) =>
        [preset.id, [...new Set(missingAssetIds.map((id) => assets[id]?.name ?? id))]])),
    };
  };
  return { result: run(), cancel: () => workers.forEach((worker) => worker.terminate()) };
}

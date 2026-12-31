import { useEffect, useMemo, useState } from "react";
import { buildHome } from "@/domain/home/build-home";
import { type ResolvedItem, resolveItems } from "@/domain/placement/resolve-items";
import type { HomeDraft } from "@/domain/schema/home-draft";
import type { PlacedItem } from "@/domain/schema/placed-item";
import type { RoomBundle } from "@/domain/schema/room-bundle";
import type { FurnishRequest, FurnishResponse } from "./furnish.worker";

type Furniture = {
  /** 다시 놓는 동안에는 이전 배치를 그대로 둔다 */
  items: readonly ResolvedItem[];
  status: "arranging" | "ready" | "failed";
};

/** 휴대폰에서 오래 걸릴 수 있어 화면을 멈추지 않게 워커에서 배치한다 */
export function useFurniture(draft: HomeDraft, assets: RoomBundle["assets"]): Furniture {
  const [result, setResult] = useState<{ draft: HomeDraft; placed: readonly PlacedItem[]; hasFailed: boolean } | null>(null);

  useEffect(() => {
    const worker = new Worker(new URL("./furnish.worker.ts", import.meta.url), { type: "module" });
    worker.addEventListener("message", ({ data }: MessageEvent<FurnishResponse>) => {
      worker.terminate();
      setResult({ draft, placed: data, hasFailed: false });
    });
    worker.addEventListener("error", () => setResult({ draft, placed: [], hasFailed: true }));
    worker.postMessage({ draft, assets } satisfies FurnishRequest);
    return () => worker.terminate();
  }, [draft, assets]);

  const items = useMemo(() => (result ? resolveItems(buildHome(result.draft), result.placed, assets) : []), [result, assets]);
  const status = result?.draft !== draft ? "arranging" : result.hasFailed ? "failed" : "ready";
  return { items, status };
}

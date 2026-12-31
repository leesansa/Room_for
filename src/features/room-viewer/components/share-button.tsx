import { useEffect, useState } from "react";
import { ShareIcon } from "@/ui/icons";
import { buildPresetUrl } from "../url-state";

const MESSAGE_DURATION_MS = 3000;

type ShareButtonProps = { title: string; presetId: string };

export function ShareButton({ title, presetId }: ShareButtonProps) {
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), MESSAGE_DURATION_MS);
    return () => clearTimeout(timer);
  }, [message]);

  const handleShare = async (): Promise<void> => {
    const url = buildPresetUrl(window.location.href, presetId);
    // 데스크톱은 공유 시트보다 링크 복사가 빠르다
    const canUseSheet = "share" in navigator && window.matchMedia("(pointer: coarse)").matches;
    try {
      if (canUseSheet) {
        await navigator.share({ title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setMessage("링크를 복사했어요");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setMessage("복사하지 못했어요. 주소창의 링크를 복사해 주세요");
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleShare}
        className="flex min-h-11 items-center gap-2 rounded-lg border-2 border-accent px-4 font-bold text-ink transition-colors hover:bg-surface-muted lg:min-h-14 lg:px-6 lg:text-lg"
      >
        <ShareIcon className="size-5 lg:size-6" />
        공유하기
      </button>
      <p role="status" className="pointer-events-none fixed inset-x-4 bottom-[calc(1.5rem+env(safe-area-inset-bottom))] z-20 flex justify-center">
        {message && <span className="rounded-lg border-2 border-surface bg-accent px-5 py-3 font-bold text-surface shadow-lg">{message}</span>}
      </p>
    </>
  );
}

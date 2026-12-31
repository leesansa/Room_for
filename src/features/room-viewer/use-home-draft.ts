import { useMemo, useState, useSyncExternalStore } from "react";
import { isValidHome, toCmDraft } from "@/domain/home/edit-home";
import { type HomeDraft, HomeDraftSchema } from "@/domain/schema/home-draft";

const subscribeNothing = (): (() => void) => () => undefined;
const getKey = (homeId: string): string => `room-for:home:${homeId}`;

/** 저장소를 막아 둔 브라우저에서는 읽기만 해도 오류가 난다 */
function readStored(homeId: string): string | null {
  try {
    return localStorage.getItem(getKey(homeId));
  } catch {
    return null;
  }
}

/** 손상됐거나 예전 형식인 값은 버리고 원래 집을 연다 */
function parseStored(text: string | null, homeId: string): HomeDraft | null {
  if (!text) return null;
  try {
    const { data } = HomeDraftSchema.safeParse(JSON.parse(text));
    return data?.id === homeId && isValidHome(data) ? data : null;
  } catch {
    return null;
  }
}

/** 고친 집을 이 브라우저에 저장하고 되돌리기를 위해 이번에 고친 순서를 기억한다 */
export function useHomeDraft(source: HomeDraft) {
  const original = useMemo(() => toCmDraft(source), [source]);
  const storedText = useSyncExternalStore(subscribeNothing, () => readStored(source.id), () => null);
  const stored = useMemo(() => parseStored(storedText, source.id), [storedText, source.id]);
  const [history, setHistory] = useState<readonly HomeDraft[]>([]);
  const [isSaved, setIsSaved] = useState(true);
  const draft = history.at(-1) ?? stored ?? original;

  const save = (next: readonly HomeDraft[]): void => {
    setHistory(next);
    try {
      localStorage.setItem(getKey(source.id), JSON.stringify(next.at(-1)));
      setIsSaved(true);
    } catch {
      setIsSaved(false);
    }
  };
  return {
    draft,
    isSaved,
    commit: (next: HomeDraft) => { if (next !== draft) save([...(history.length > 0 ? history : [draft]), next]); },
    undo: history.length > 1 ? () => save(history.slice(0, -1)) : null,
    reset: () => save([...(history.length > 0 ? history : [draft]), original]),
  };
}

import { useMemo, useState, useSyncExternalStore } from "react";
import { isValidHome, toCmDraft } from "@/domain/home/edit-home";
import { type HomeDraft, HomeDraftSchema } from "@/domain/schema/home-draft";

export const subscribeNothing = (): (() => void) => () => undefined;
const getKey = (homeId: string): string => `room-for:home:${homeId}`;

/** 저장소를 막아 둔 브라우저에서는 읽기만 해도 오류가 난다 */
export function readStored(homeId: string): string | null {
  try {
    return localStorage.getItem(getKey(homeId));
  } catch {
    return null;
  }
}

/** 손상됐거나 예전 형식인 값은 버리고 원래 집을 연다 */
export function parseStored(text: string | null, homeId: string): HomeDraft | null {
  if (!text) return null;
  try {
    const { data } = HomeDraftSchema.safeParse(JSON.parse(text));
    return data?.id === homeId && isValidHome(data) ? data : null;
  } catch {
    return null;
  }
}

/** 저장했으면 true */
export function writeStored(homeId: string, draft: HomeDraft): boolean {
  try {
    localStorage.setItem(getKey(homeId), JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function clearStoredHome(homeId: string): void {
  try {
    localStorage.removeItem(getKey(homeId));
  } catch {
    // 저장소를 막아 둔 브라우저에는 지울 것도 없다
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
    const latest = next.at(-1);
    if (latest) setIsSaved(writeStored(source.id, latest));
  };
  return {
    draft,
    isSaved,
    commit: (next: HomeDraft) => { if (next !== draft) save([...(history.length > 0 ? history : [draft]), next]); },
    undo: history.length > 1 ? () => save(history.slice(0, -1)) : null,
    reset: () => save([...(history.length > 0 ? history : [draft]), original]),
  };
}

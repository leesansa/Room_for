import { createStore, type StoreApi } from "zustand/vanilla";

export type ViewerState = { presetId: string; selectPreset: (presetId: string) => void };
export type ViewerStore = StoreApi<ViewerState>;

/** 서버 요청이나 방 사이에 상태가 섞이지 않도록 마운트마다 만든다 */
export function createViewerStore(presetId: string): ViewerStore {
  return createStore<ViewerState>((set) => ({ presetId, selectPreset: (next) => set({ presetId: next }) }));
}

import { createStore, type StoreApi } from "zustand/vanilla";

export type ViewerState = {
  presetId: string;
  selectedItemId: string | null;
  selectPreset: (presetId: string) => void;
  selectItem: (itemId: string | null) => void;
};
export type ViewerStore = StoreApi<ViewerState>;

/** 서버 요청이나 방 사이에 상태가 섞이지 않도록 마운트마다 만든다 */
export function createViewerStore(presetId: string): ViewerStore {
  return createStore<ViewerState>((set) => ({
    presetId,
    selectedItemId: null,
    // 주소 동기화가 같은 프리셋을 다시 고를 때는 선택한 가구를 유지한다
    selectPreset: (next) => set((state) => (state.presetId === next ? state : { presetId: next, selectedItemId: null })),
    selectItem: (selectedItemId) => set({ selectedItemId }),
  }));
}

import { expect, it } from "vitest";
import { createViewerStore } from "./viewer-store";

it("프리셋이 실제로 바뀔 때만 가구 선택을 푼다", () => {
  const store = createViewerStore("wfh");
  store.getState().selectItem("bed");
  store.getState().selectPreset("wfh");
  expect(store.getState().selectedItemId).toBe("bed");
  store.getState().selectPreset("cat");
  expect(store.getState()).toMatchObject({ presetId: "cat", selectedItemId: null });
});

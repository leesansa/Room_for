import { arrangeFurniture, type Arrangement } from "@/domain/custom-room/arrange";
import { RECIPES } from "@/domain/custom-room/recipes";
import type { RoomBundle } from "@/domain/schema/room-bundle";

export type ArrangeRequest = { floorplan: RoomBundle["floorplan"]; presetId: string; assets: RoomBundle["assets"] };
export type ArrangeResponse = Arrangement;

self.addEventListener("message", ({ data }: MessageEvent<ArrangeRequest>) => {
  const recipe = RECIPES[data.presetId];
  // 던진 오류는 부른 쪽의 error 이벤트로 전달된다
  if (!recipe) throw new Error(`배치 규칙이 없는 프리셋입니다: ${data.presetId}`);
  self.postMessage(arrangeFurniture(data.floorplan, data.presetId, recipe, data.assets) satisfies ArrangeResponse);
});

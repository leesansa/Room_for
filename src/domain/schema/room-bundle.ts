import type { FurnitureAsset } from "./asset";
import type { Floorplan } from "./floorplan";
import type { Layout } from "./layout";
import type { Preset } from "./preset";

/** 서버가 뷰어에 넘기는 직렬화 가능한 데이터 묶음. variants[0]이 기본 프리셋이다 */
export type RoomBundle = {
  floorplan: Floorplan;
  variants: [RoomVariant, ...RoomVariant[]];
  assets: Record<string, FurnitureAsset>;
};
export type RoomVariant = { preset: Preset; layout: Layout };

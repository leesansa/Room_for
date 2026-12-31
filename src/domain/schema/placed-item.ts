import { z } from "zod";
import { IdSchema, Vec2Schema } from "./common";

const MountSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("floor"), at: Vec2Schema }),
  z.strictObject({
    type: z.literal("wall"),
    wallId: IdSchema,
    /** 벽 시작 노드에서 물건 중심까지의 거리 */
    offset: z.number().nonnegative(),
    /** 바닥에서 물건 아랫면까지의 높이 */
    height: z.number().nonnegative(),
    side: z.enum(["left", "right"]),
  }),
  /** 바닥 가구 위 소품. at은 부모 로컬 좌표 */
  z.strictObject({ type: z.literal("surface"), itemId: IdSchema, at: Vec2Schema }),
]);

export const PlacedItemSchema = z.strictObject({
  id: IdSchema,
  assetId: IdSchema,
  mount: MountSchema,
  rotationDeg: z.number().default(0),
});
export type PlacedItem = z.infer<typeof PlacedItemSchema>;

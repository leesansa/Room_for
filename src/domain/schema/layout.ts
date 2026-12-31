import { z } from "zod";
import { IdSchema } from "./common";
import { PlacedItemSchema } from "./placed-item";

export const LayoutSchema = z.strictObject({
  schemaVersion: z.literal(1),
  floorplanId: IdSchema,
  presetId: IdSchema,
  items: z.array(PlacedItemSchema).min(1),
  /** 3D 이름 라벨. 화면 왼쪽, 오른쪽 순서 */
  labels: z.array(z.strictObject({ itemId: IdSchema, text: z.string().min(1) })).max(2),
  /** 가구 배치 표 */
  placements: z.array(z.strictObject({
    itemId: IdSchema,
    name: z.string().min(1),
    location: z.string().min(1),
  })).min(1),
});
export type Layout = z.infer<typeof LayoutSchema>;

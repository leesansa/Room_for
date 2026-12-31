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
  /** 치수 배지. 숫자는 적지 않고 두 가구 사이를 계산한다. 도면의 붙박이도 가리킬 수 있다.
   * 첫 번째는 3D에도 그리므로 기본 각도에서 바닥이 가려지지 않는 간격이어야 한다 */
  clearances: z.array(z.strictObject({
    label: z.string().min(1),
    betweenItemIds: z.tuple([IdSchema, IdSchema]),
  })).max(2),
});
export type Layout = z.infer<typeof LayoutSchema>;

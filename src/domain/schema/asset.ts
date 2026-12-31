import { z } from "zod";
import { IdSchema, LengthSchema } from "./common";

/** 기본 도형으로 조립하는 모양. 같은 값이 3D 형상과 2D 도면 기호를 함께 정한다 */
export const FurnitureShapeSchema = z.enum([
  "bar-table", "basin", "bed", "books", "bookcase", "cat", "cat-hammock", "cat-step", "cat-tower",
  "chair", "coffee-machine", "coffee-table", "desk", "fridge", "kitchen-counter", "kitchen-upper",
  "lounge-chair", "monitor", "plant", "rug", "rug-round", "shoe-cabinet", "shower", "sideboard",
  "sofa", "stool", "table-lamp", "toilet", "wall-shelf",
]);
export type FurnitureShape = z.infer<typeof FurnitureShapeSchema>;

export const FurnitureAssetSchema = z.strictObject({
  schemaVersion: z.literal(1),
  id: IdSchema,
  name: z.string().min(1),
  shape: FurnitureShapeSchema,
  /** 정면 +Z, 원점은 바닥 중앙 */
  dimensions: z.strictObject({ w: LengthSchema, d: LengthSchema, h: LengthSchema }),
});
export type FurnitureAsset = z.infer<typeof FurnitureAssetSchema>;

import { z } from "zod";
import { IdSchema, LengthSchema } from "./common";

/** 기본 도형으로 조립하는 모양. 같은 값이 3D 형상과 2D 도면 기호를 함께 정한다 */
export const FurnitureShapeSchema = z.enum([
  "bar-table", "basin", "bed", "blender", "books", "bookcase", "cardboard-box", "cat", "cat-hammock",
  "cat-step", "cat-tower", "chair", "coat-rack", "coffee-machine", "coffee-table", "desk", "floor-lamp",
  "fridge", "kitchen-counter", "kitchen-upper", "lounge-chair", "low-table", "monitor", "plant", "pouf", "radio",
  "rug", "rug-round", "shoe-cabinet", "shower", "sideboard", "sofa", "speaker", "stool", "table-lamp",
  "toaster", "toilet", "trash-can", "tv", "wall-shelf", "wardrobe",
]);
export type FurnitureShape = z.infer<typeof FurnitureShapeSchema>;

/** scripts/convert-models.mjs가 채운다. 파일은 이미 dimensions에 맞춰져 있어 런타임에 크기를 보정하지 않는다 */
const FurnitureModelSchema = z.strictObject({
  src: z.string().regex(/^\/models\/[a-z0-9-]+\.[0-9a-f]{8}\.glb$/),
  license: z.strictObject({
    type: z.enum(["CC0-1.0", "CC-BY-4.0"]),
    title: z.string().min(1),
    author: z.string().min(1),
    sourceUrl: z.url(),
  }),
});

export const FurnitureAssetSchema = z.strictObject({
  schemaVersion: z.literal(1),
  id: IdSchema,
  name: z.string().min(1),
  shape: FurnitureShapeSchema,
  /** 정면 +Z, 원점은 바닥 중앙 */
  dimensions: z.strictObject({ w: LengthSchema, d: LengthSchema, h: LengthSchema }),
  /** 없거나 불러오지 못하면 shape로 그린다 */
  model: FurnitureModelSchema.optional(),
});
export type ModelLicense = z.infer<typeof FurnitureModelSchema>["license"];
export type FurnitureAsset = z.infer<typeof FurnitureAssetSchema>;

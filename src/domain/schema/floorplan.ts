import { z } from "zod";
import { IdSchema, LengthSchema, Vec2Schema } from "./common";
import { PlacedItemSchema } from "./placed-item";

export const FloorMaterialSchema = z.enum(["oak", "walnut", "tile"]);
export type FloorMaterial = z.infer<typeof FloorMaterialSchema>;

const openingBase = {
  id: IdSchema,
  /** 벽 시작 노드에서 개구부 시작점까지의 거리 */
  offset: z.number().nonnegative(),
  width: LengthSchema,
  height: LengthSchema,
};

const OpeningSchema = z.discriminatedUnion("type", [
  z.strictObject({ ...openingBase, type: z.literal("window"), sillHeight: LengthSchema }),
  /** 문짝 없이 뚫린 통로 */
  z.strictObject({ ...openingBase, type: z.literal("passage") }),
  z.strictObject({
    ...openingBase,
    type: z.literal("door"),
    hinge: z.enum(["start", "end"]),
    /** 벽 진행 방향(from → to) 기준으로 문이 열리는 쪽 */
    swing: z.enum(["left", "right"]),
  }),
]);
export type Opening = z.infer<typeof OpeningSchema>;

const WallSchema = z.strictObject({
  id: IdSchema,
  from: IdSchema,
  to: IdSchema,
  thickness: LengthSchema,
  openings: z.array(OpeningSchema),
});
export type Wall = z.infer<typeof WallSchema>;

const RoomSchema = z.strictObject({
  id: IdSchema,
  name: z.string().min(1),
  /** 화면 기준 시계방향 노드 */
  boundary: z.array(IdSchema).min(4),
  floorMaterial: FloorMaterialSchema.optional(),
});
export type Room = z.infer<typeof RoomSchema>;

export const FloorplanSchema = z.strictObject({
  schemaVersion: z.literal(1),
  id: IdSchema,
  name: z.string().min(1),
  /** 표기 면적(욕실 포함, 벽 중심선 기준) */
  nominalAreaSqm: z.number().positive(),
  ceilingHeight: LengthSchema,
  nodes: z.record(IdSchema, Vec2Schema),
  walls: z.array(WallSchema).min(4),
  rooms: z.array(RoomSchema).min(1),
  fixtures: z.array(PlacedItemSchema),
  /** 돌하우스 카메라 회전 범위 전체에서 실내를 가려 숨기는 벽 */
  cutawayWallIds: z.array(IdSchema),
});
export type Floorplan = z.infer<typeof FloorplanSchema>;

import { z } from "zod";
import { IdSchema, LengthSchema, RoomKindSchema, Vec2Schema } from "./common";
import { FloorMaterialSchema } from "./floorplan";

const lineOnWall = { id: IdSchema, from: Vec2Schema, to: Vec2Schema };

/** 도면 그림에서 읽은 집. 좌표는 그림의 단위이고 실제 크기는 면적으로 정한다 */
export const HomeDraftSchema = z.strictObject({
  id: IdSchema,
  name: z.string().min(1),
  /** 공개 도면의 출처. 사용자가 올린 도면에는 없다 */
  source: z.strictObject({ title: z.string(), author: z.string(), url: z.url(), licenseName: z.string(), licenseUrl: z.url() }).optional(),
  areaSqm: z.number().positive(),
  /** inner는 바깥벽을 뺀 면적(전용면적), outer는 바깥벽까지 넣은 면적 */
  areaBasis: z.enum(["inner", "outer"]),
  /** 방에 넣은 확장 발코니의 넓이(그림 단위의 제곱). 전용면적에 들어가지 않으므로 크기를 구할 때 뺀다 */
  extensionArea: z.number().positive().optional(),
  ceilingHeight: LengthSchema,
  rooms: z.array(z.strictObject({
    id: IdSchema,
    name: z.string().min(1),
    /** 가구를 고르는 기준. 전에 저장한 집에는 없다 */
    kind: RoomKindSchema.optional(),
    floorMaterial: FloorMaterialSchema,
    /** 벽 중심선을 화면 기준 시계방향으로 돈 꼭짓점 */
    corners: z.array(Vec2Schema).min(4),
    /** 발코니는 전용면적에 들어가지 않으므로 크기를 구할 때 뺀다 */
    isBalcony: z.literal(true).optional(),
  })).min(1),
  /** 벽 중심선 위의 선분. 문은 from에 경첩이 있다 */
  openings: z.array(z.discriminatedUnion("type", [
    z.strictObject({ ...lineOnWall, type: z.literal("window") }),
    z.strictObject({ ...lineOnWall, type: z.literal("passage") }),
    z.strictObject({ ...lineOnWall, type: z.literal("door"), swing: z.enum(["left", "right"]) }),
  ])),
});
export type HomeDraft = z.infer<typeof HomeDraftSchema>;

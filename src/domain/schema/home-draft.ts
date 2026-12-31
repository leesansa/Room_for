import { z } from "zod";
import { IdSchema, LengthSchema, Vec2Schema } from "./common";
import { FloorMaterialSchema } from "./floorplan";

const lineOnWall = { id: IdSchema, from: Vec2Schema, to: Vec2Schema };

/** 도면 그림에서 읽은 집. 좌표는 그림의 단위이고 실제 크기는 면적으로 정한다 */
export const HomeDraftSchema = z.strictObject({
  id: IdSchema,
  name: z.string().min(1),
  source: z.strictObject({ title: z.string(), author: z.string(), url: z.url(), licenseName: z.string(), licenseUrl: z.url() }),
  areaSqm: z.number().positive(),
  /** inner는 바깥벽을 뺀 면적(전용면적), outer는 바깥벽까지 넣은 면적 */
  areaBasis: z.enum(["inner", "outer"]),
  ceilingHeight: LengthSchema,
  rooms: z.array(z.strictObject({
    id: IdSchema,
    name: z.string().min(1),
    floorMaterial: FloorMaterialSchema,
    /** 벽 중심선을 화면 기준 시계방향으로 돈 꼭짓점 */
    corners: z.array(Vec2Schema).min(4),
  })).min(1),
  /** 벽 중심선 위의 선분. 문은 from에 경첩이 있다 */
  openings: z.array(z.discriminatedUnion("type", [
    z.strictObject({ ...lineOnWall, type: z.literal("window") }),
    z.strictObject({ ...lineOnWall, type: z.literal("passage") }),
    z.strictObject({ ...lineOnWall, type: z.literal("door"), swing: z.enum(["left", "right"]) }),
  ])),
});
export type HomeDraft = z.infer<typeof HomeDraftSchema>;

import { z } from "zod";

const PointSchema = z.object({ x: z.number(), y: z.number() });

/** AI가 도면 그림에서 읽은 그대로의 값. 좌표는 가로와 세로를 각각 0~1000으로 본 값이고 방끼리 조금씩 어긋날 수 있다 */
export const PlanReadingSchema = z.object({
  isFloorplan: z.boolean(),
  rooms: z.array(z.object({
    name: z.string(),
    kind: z.enum(["living", "bedroom", "kitchen", "bathroom", "entrance", "balcony", "utility", "storage", "hallway", "other"]),
    corners: z.array(PointSchema),
  })),
  /** 발코니를 확장해 방에 넣은 자리의 마주 보는 두 꼭짓점 */
  balconyExtensions: z.array(z.object({ from: PointSchema, to: PointSchema })),
  openings: z.array(z.object({
    type: z.enum(["door", "window", "passage"]),
    /** 문은 경첩이 있는 쪽 */
    from: PointSchema,
    to: PointSchema,
    /** 문이 열리는 쪽에 있는 점. 알 수 없으면 null */
    opensToward: PointSchema.nullable(),
  })),
});
export type PlanReading = z.infer<typeof PlanReadingSchema>;

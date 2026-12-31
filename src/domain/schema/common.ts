import { z } from "zod";

export const IdSchema = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);

/** [x, z], 미터. +x 동쪽, +z 남쪽(도면 아래) */
export const Vec2Schema = z.tuple([z.number(), z.number()]);
export type Vec2 = z.infer<typeof Vec2Schema>;

export const RoomKindSchema = z.enum(["living", "bedroom", "kitchen", "bathroom", "entrance", "balcony", "utility", "storage", "hallway", "other"]);

export const HexColorSchema = z.string().regex(/^#[0-9a-f]{6}$/i);
export const LengthSchema = z.number().positive();

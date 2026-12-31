import { z } from "zod";
import { HexColorSchema, IdSchema } from "./common";
import { FloorMaterialSchema } from "./floorplan";

const TimeOfDaySchema = z.enum(["morning", "sunset"]);
export type TimeOfDay = z.infer<typeof TimeOfDaySchema>;

export const PresetSchema = z.strictObject({
  schemaVersion: z.literal(1),
  id: IdSchema,
  title: z.string().min(1),
  subtitle: z.string().min(1),
  icon: z.enum(["laptop", "cat", "cup"]),
  palette: z.strictObject({
    wallColor: HexColorSchema,
    floorMaterial: FloorMaterialSchema,
    accentColor: HexColorSchema,
  }),
  defaultTime: TimeOfDaySchema,
});
export type Preset = z.infer<typeof PresetSchema>;
export type Palette = Preset["palette"];

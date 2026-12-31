import { describe, expect, it } from "vitest";
import type { RoomVariant } from "@/domain/schema/room-bundle";
import { buildPresetUrl, resolveVariant } from "./url-state";

const variant = (id: string): RoomVariant => ({
  preset: {
    schemaVersion: 1, id, title: id, subtitle: id, icon: "cup", defaultTime: "morning",
    palette: { wallColor: "#ffffff", floorMaterial: "oak", accentColor: "#000000" },
  },
  layout: { schemaVersion: 1, floorplanId: "f", presetId: id, items: [], labels: [], placements: [], clearances: [] },
});
const variants: [RoomVariant, ...RoomVariant[]] = [variant("wfh"), variant("cat")];

describe("resolveVariant", () => {
  it.each([
    [{ preset: "cat" }, "cat"], [{ preset: ["cat", "wfh"] }, "cat"],
    [{}, "wfh"], [{ preset: "../etc" }, "wfh"], [{ preset: "" }, "wfh"],
  ])("%j → %s", (raw, expected) => expect(resolveVariant(raw, variants).preset.id).toBe(expected));
});

it("다른 쿼리를 보존하고 왕복해도 같은 프리셋이다", () => {
  const url = new URL(buildPresetUrl("https://example.com/rooms/a?utm_source=x&preset=wfh", "cat"));
  expect(url.searchParams.get("utm_source")).toBe("x");
  expect(resolveVariant(Object.fromEntries(url.searchParams), variants).preset.id).toBe("cat");
});

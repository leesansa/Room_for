import { describe, expect, it } from "vitest";
import type { RoomVariant } from "@/domain/schema/room-bundle";
import { buildPresetUrl, buildRoomPath, resolveVariantFromUrl } from "./url-state";

const variant = (id: string): RoomVariant => ({
  preset: {
    schemaVersion: 1, id, title: id, subtitle: id, icon: "cup", defaultTime: "morning",
    palette: { wallColor: "#ffffff", floorMaterial: "oak", accentColor: "#000000" },
  },
  layout: { schemaVersion: 1, floorplanId: "f", presetId: id, items: [], labels: [], placements: [], clearances: [] },
});
const variants: [RoomVariant, ...RoomVariant[]] = [variant("wfh"), variant("cat")];

describe("buildRoomPath", () => {
  it.each([
    [{ preset: "cat" }, "/rooms/f/cat"], [{ preset: ["cat", "wfh"] }, "/rooms/f/cat"],
    [{}, "/rooms/f/wfh"], [{ preset: "../etc" }, "/rooms/f/wfh"], [{ preset: "" }, "/rooms/f/wfh"],
    [{ preset: "cat", utm_source: "x&y", tag: ["a", "b"], empty: undefined }, "/rooms/f/cat?utm_source=x%26y&tag=a&tag=b"],
  ])("%j → %s", (raw, expected) => expect(buildRoomPath("f", variants, raw)).toBe(expected));
});

it("다른 쿼리를 보존하고 왕복해도 같은 프리셋이다", () => {
  const url = buildPresetUrl("https://example.com/rooms/a/wfh?utm_source=x", "cat");
  expect(url).toBe("https://example.com/rooms/a/cat?utm_source=x");
  expect(resolveVariantFromUrl(url, variants).preset.id).toBe("cat");
});

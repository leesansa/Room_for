import { buildHome } from "@/domain/home/build-home";
import { furnishHome } from "@/domain/home/furnish-home";
import type { HomeDraft } from "@/domain/schema/home-draft";
import type { PlacedItem } from "@/domain/schema/placed-item";
import type { RoomBundle } from "@/domain/schema/room-bundle";

export type FurnishRequest = { draft: HomeDraft; assets: RoomBundle["assets"] };
export type FurnishResponse = PlacedItem[];

addEventListener("message", ({ data: { draft, assets } }: MessageEvent<FurnishRequest>) => {
  postMessage(furnishHome(draft, buildHome(draft), assets) satisfies FurnishResponse);
});

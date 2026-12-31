import { expect, it } from "vitest";
import type { ResolvedItem } from "@/domain/placement/resolve-items";
import { type FurnitureScene, getItemKey, switchItems } from "./transition";

const item = (id: string, assetId = id): ResolvedItem => ({
  id, at: [0, 0], elevation: 0, rotationDeg: 0,
  asset: { schemaVersion: 1, id: assetId, name: id, shape: "rug", dimensions: { w: 1, d: 1, h: 1 } },
});
const a = [item("bed"), item("desk"), item("rug", "rug-square")];
const b = [item("bed"), item("sofa"), item("rug", "rug-round")];
const c = [item("bed"), item("stool")];
const leaving = (scene: FurnitureScene): string[] => scene.leaving.map(getItemKey);

it("공통 가구는 남기고 빠지거나 에셋이 바뀐 가구만 내보낸다", () => {
  expect(leaving(switchItems({ items: a, leaving: [], isFirst: true }, b))).toEqual(["desk:desk", "rug:rug-square"]);
});

it("연달아 바꿔도 중복 없이 최신 배치만 남기고, 되돌아온 가구는 내보내지 않는다", () => {
  const toB = switchItems({ items: a, leaving: [], isFirst: true }, b);
  expect(leaving(switchItems(toB, c))).toEqual(["desk:desk", "rug:rug-square", "sofa:sofa", "rug:rug-round"]);
  const back = switchItems(toB, a);
  expect(back.items).toBe(a);
  expect(leaving(back)).toEqual(["sofa:sofa", "rug:rug-round"]);
});

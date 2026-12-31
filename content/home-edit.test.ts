import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildHome, splitWalls } from "@/domain/home/build-home";
import { addOpening, changeAreaBasis, isValidHome, moveOpening, moveWall, removeOpening, resizeOpening, toCmDraft } from "@/domain/home/edit-home";
import { measureRoom } from "@/domain/home/room-size";
import { type HomeDraft, HomeDraftSchema } from "@/domain/schema/home-draft";

const draft = toCmDraft(HomeDraftSchema.parse(JSON.parse(readFileSync(join(import.meta.dirname, "homes/three-room.json"), "utf8"))));
const sizeOf = (home: HomeDraft, roomId: string) => {
  const floorplan = buildHome(home);
  const room = floorplan.rooms.find(({ id }) => id === roomId);
  if (!room) throw new Error(roomId);
  return measureRoom(floorplan, room);
};
const wallBetween = (home: HomeDraft, a: string, b?: string): string => {
  const wall = splitWalls(home).find(({ roomIds }) => roomIds.includes(a) && (b ? roomIds.includes(b) : roomIds.length === 1));
  if (!wall) throw new Error(`${a} ${b}`);
  return wall.id;
};

describe("집 고치기", () => {
  it("cm로 바꿔도 같은 집이다", () => {
    expect(isValidHome(draft)).toBe(true);
    expect(draft.areaSqm).toBe(102);
    expect(sizeOf(draft, "kitchen").inner?.width).toBeCloseTo(3.27, 1);
  });

  it("사이 벽을 옮기면 두 방만 바뀌고 집 면적은 그대로다", () => {
    const moved = moveWall(draft, wallBetween(draft, "kitchen", "living"), 20);
    const change = sizeOf(moved, "kitchen").areaSqm - sizeOf(draft, "kitchen").areaSqm;
    expect(Math.abs(change)).toBeGreaterThan(0.5);
    expect(sizeOf(moved, "living").areaSqm - sizeOf(draft, "living").areaSqm).toBeCloseTo(-change, 1);
    expect(sizeOf(moved, "bedroom-1")).toEqual(sizeOf(draft, "bedroom-1"));
    expect(moved.areaSqm).toBeCloseTo(102, 5);
  });

  const xOf = (home: HomeDraft, roomId: string, side: "min" | "max"): number =>
    Math[side](...(home.rooms.find(({ id }) => id === roomId)?.corners ?? []).map(([x]) => x));
  const kitchenWall = splitWalls(draft).find(({ from, to, roomIds }) => from[0] === to[0] && roomIds.includes("kitchen") && roomIds.includes("living"))?.id ?? "";

  it("막히면 그 앞에서 멈춘다", () => {
    const moved = moveWall(draft, kitchenWall, -2000);
    expect(isValidHome(moved)).toBe(true);
    expect(xOf(moved, "kitchen", "min")).toBeLessThan(xOf(draft, "kitchen", "min"));
    expect(xOf(moved, "kitchen", "min")).toBeGreaterThan(xOf(draft, "living", "min"));
  });

  it("나란한 벽 가까이에서는 줄을 맞춘다", () => {
    const target = xOf(draft, "bedroom-3", "max");
    const moved = moveWall(draft, kitchenWall, target - xOf(draft, "kitchen", "min") + 2);
    expect(xOf(moved, "kitchen", "min")).toBe(target);
  });

  it("어떤 순서로 옮겨도 올바른 도면만 남는다", () => {
    let home = draft;
    let changed = 0;
    let seed = 7;
    const next = (limit: number): number => { seed = (seed * 48271) % 2147483647; return seed % limit; };
    for (let i = 0; i < 120; i += 1) {
      const walls = splitWalls(home);
      const wall = walls[next(walls.length)];
      const opening = home.openings[next(home.openings.length)];
      const delta = next(161) - 80;
      const result = i % 3 === 0 && opening ? moveOpening(home, opening.id, delta) : moveWall(home, wall?.id ?? "", delta);
      if (result !== home) changed += 1;
      home = result;
      expect(isValidHome(home)).toBe(true);
    }
    expect(changed).toBeGreaterThan(40);
  });

  it("문과 창문을 더하고 너비를 바꾸고 뺀다", () => {
    const added = addOpening(draft, wallBetween(draft, "kitchen"), "window");
    if (!added) throw new Error("자리가 있어야 합니다");
    expect(isValidHome(added.draft)).toBe(true);
    const wide = resizeOpening(added.draft, added.id, 140);
    expect(wide && isValidHome(wide)).toBe(true);
    expect(resizeOpening(added.draft, added.id, 900)).toBeNull();
    expect(removeOpening(added.draft, added.id)).toEqual(draft);
  });

  it("면적을 고치면 집 전체가 커지고, 기준을 바꾸면 크기는 그대로다", () => {
    expect(sizeOf(toCmDraft({ ...draft, areaSqm: 130 }), "kitchen").areaSqm).toBeGreaterThan(sizeOf(draft, "kitchen").areaSqm * 1.2);
    const inner = changeAreaBasis(draft, "inner");
    expect(inner.areaSqm).toBeLessThan(102);
    expect(sizeOf(inner, "living").areaSqm).toBeCloseTo(sizeOf(draft, "living").areaSqm, 5);
  });
});

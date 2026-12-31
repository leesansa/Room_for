import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildHome, getAreaSqm } from "@/domain/home/build-home";
import { isValidHome, toCmDraft } from "@/domain/home/edit-home";
import { repairReading, toImageScale } from "@/domain/home/repair-reading";
import { measureRoom } from "@/domain/home/room-size";
import type { Vec2 } from "@/domain/schema/common";
import { type HomeDraft, HomeDraftSchema } from "@/domain/schema/home-draft";
import type { PlanReading } from "@/domain/schema/plan-reading";

const truth = HomeDraftSchema.parse(JSON.parse(readFileSync(join(import.meta.dirname, "homes/three-room.json"), "utf8")));
const home = { id: "my-home", name: "내 집", areaSqm: truth.areaSqm, areaBasis: truth.areaBasis };

/** 정답 도면을 AI가 흔들리게 읽은 것처럼 바꾼다 */
function misread(jitterPx: number, seed: number): PlanReading {
  let state = seed;
  const shake = ([x, z]: Vec2): { x: number; y: number } => {
    const next = (): number => { state = (state * 48271) % 2147483647; return ((state / 2147483647) * 2 - 1) * jitterPx; };
    return { x: x + next(), y: z + next() };
  };
  return {
    isFloorplan: true, balconyExtensions: [],
    rooms: truth.rooms.map(({ name, corners }) => ({ name, kind: "other", corners: corners.map(shake) })),
    openings: truth.openings.map(({ type, from, to }) => ({ type, from: shake(from), to: shake(to), opensToward: null })),
  };
}
const sizesOf = (draft: HomeDraft): Map<string, number> => {
  const floorplan = buildHome(draft);
  return new Map(floorplan.rooms.map((room) => [room.name, measureRoom(floorplan, room).areaSqm]));
};
const square = (name: string, x0: number, y0: number, x1: number, y1: number, kind: PlanReading["rooms"][number]["kind"] = "other") =>
  ({ name, kind, corners: [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }] });

describe("AI가 읽은 도면 바로잡기", () => {
  it.each([1, 2, 3, 4, 5, 6])("좌표가 흔들려도 올바른 집이 되고 방 크기가 비슷하다 (%i)", (seed) => {
    const repaired = repairReading(misread(5, seed), home);
    if (!repaired) throw new Error("집을 만들지 못했습니다");
    expect(isValidHome(repaired.draft)).toBe(true);
    expect(repaired.droppedRooms).toEqual([]);
    expect(repaired.draft.openings.length).toBeGreaterThanOrEqual(truth.openings.length - 2);
    const expected = sizesOf(truth);
    for (const [name, area] of sizesOf(repaired.draft)) expect(Math.abs(area - (expected.get(name) ?? 0))).toBeLessThan(1);
  });

  it("겹쳐 읽은 방은 작은 방을 남기고, 비스듬한 벽은 직각으로 바꾼다", () => {
    const repaired = repairReading({
      isFloorplan: true, balconyExtensions: [], openings: [],
      rooms: [
        { name: "거실", kind: "living", corners: [{ x: 0, y: 0 }, { x: 800, y: 0 }, { x: 800, y: 500 }, { x: 700, y: 600 }, { x: 0, y: 600 }] },
        square("욕실", 0, 0, 200, 200, "bathroom"),
      ],
    }, { ...home, areaSqm: 40 });
    expect(repaired?.draft.rooms.map(({ name }) => name)).toEqual(["거실", "욕실"]);
    expect(repaired && isValidHome(repaired.draft)).toBe(true);
  });

  it("열린 문짝을 따라 대각선으로 읽은 문도 맞닿은 벽에 붙인다", () => {
    const repaired = repairReading({
      isFloorplan: true, balconyExtensions: [],
      rooms: [square("거실", 0, 0, 500, 500), square("안방", 500, 0, 900, 500)],
      openings: [
        { type: "door", from: { x: 498, y: 200 }, to: { x: 570, y: 270 }, opensToward: { x: 560, y: 210 } },
        { type: "door", from: { x: 100, y: 499 }, to: { x: 170, y: 430 }, opensToward: { x: 120, y: 440 } },
      ],
    }, { ...home, areaSqm: 45 });
    expect(repaired?.draft.openings.map(({ from, to }) => [from, to])).toEqual([
      [[500, 200], [500, 270]],
      [[100, 500], [170, 500]],
    ]);
  });

  it("발코니는 전용면적에서 빼고 크기를 구한다", () => {
    const rooms = [square("거실", 0, 0, 600, 400, "living")];
    const alone = repairReading({ isFloorplan: true, balconyExtensions: [], rooms, openings: [] }, { ...home, areaSqm: 24, areaBasis: "inner" });
    const withBalcony = repairReading({ isFloorplan: true, balconyExtensions: [], rooms: [...rooms, square("발코니", 0, 400, 600, 520, "balcony")], openings: [] }, { ...home, areaSqm: 24, areaBasis: "inner" });
    if (!alone || !withBalcony) throw new Error("집을 만들지 못했습니다");
    expect(sizesOf(alone.draft).get("거실")).toBeCloseTo(24, 0);
    expect(sizesOf(withBalcony.draft).get("거실")).toBeCloseTo(24, 0);
  });

  it("0~1000 좌표를 그림 비율에 맞춰 방이 찌그러지지 않는다", () => {
    const reading: PlanReading = { isFloorplan: true, balconyExtensions: [], rooms: [square("거실", 100, 100, 900, 900)], openings: [] };
    const repaired = repairReading(toImageScale(reading, { width: 1200, height: 600 }), { ...home, areaSqm: 50 });
    if (!repaired) throw new Error("집을 만들지 못했습니다");
    const floorplan = buildHome(repaired.draft);
    const [room] = floorplan.rooms;
    const inner = room && measureRoom(floorplan, room).inner;
    expect((inner?.width ?? 0) / (inner?.depth ?? 1)).toBeGreaterThan(1.9);
  });

  it("방에 넣은 확장 발코니를 빼고 크기를 구하고, 방 밖이거나 너무 넓은 값은 무시한다", () => {
    const readWith = (balconyExtensions: PlanReading["balconyExtensions"]) => {
      const repaired = repairReading({ isFloorplan: true, balconyExtensions, rooms: [square("거실", 0, 0, 600, 520, "living")], openings: [] }, { ...home, areaSqm: 24, areaBasis: "inner" });
      if (!repaired) throw new Error("집을 만들지 못했습니다");
      const cm = toCmDraft(repaired.draft);
      expect(getAreaSqm(cm, 0.01)).toBeCloseTo(24, 5);
      return sizesOf(cm).get("거실") ?? 0;
    };
    const plain = readWith([]);
    expect(plain).toBeCloseTo(24, 0);
    expect(readWith([{ from: { x: 0, y: 400 }, to: { x: 600, y: 520 } }])).toBeGreaterThan(30);
    expect(readWith([{ from: { x: 0, y: 700 }, to: { x: 600, y: 800 } }])).toBeCloseTo(plain, 5);
    expect(readWith([{ from: { x: 0, y: 0 }, to: { x: 600, y: 520 } }])).toBeCloseTo(plain, 5);
  });

  it("집을 만들 수 없는 값은 null이다", () => {
    expect(repairReading({ isFloorplan: true, balconyExtensions: [], rooms: [], openings: [] }, home)).toBeNull();
    expect(repairReading({ isFloorplan: true, balconyExtensions: [], rooms: [{ name: "점", kind: "other", corners: [{ x: 1, y: 1 }] }], openings: [] }, home)).toBeNull();
    // 가운데가 뚫린 방만 남으면 벽을 그릴 수 없다
    expect(repairReading({ isFloorplan: true, balconyExtensions: [], rooms: [square("발코니", 0, 0, 100, 100, "balcony")], openings: [] }, home)).toBeNull();
  });
});

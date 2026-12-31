import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildHome } from "@/domain/home/build-home";
import { getNode } from "@/domain/floorplan/wall-shape";
import { measureRoom } from "@/domain/home/room-size";
import { HomeDraftSchema } from "@/domain/schema/home-draft";
import { validateFloorplan } from "@/domain/validation/validate-floorplan";

const draft = HomeDraftSchema.parse(JSON.parse(readFileSync(join(import.meta.dirname, "homes/three-room.json"), "utf8")));
const floorplan = buildHome(draft);
const rooms = floorplan.rooms.map((room) => measureRoom(floorplan, room));

describe("도면에서 읽은 집", () => {
  it("위상 계약을 지키고 개구부를 모두 벽에 넣는다", () => {
    expect(validateFloorplan(floorplan)).toEqual([]);
    expect(floorplan.walls.flatMap((wall) => wall.openings)).toHaveLength(draft.openings.length);
  });

  // 면적만 넣고 계산한 길이를 원본 도면에 적힌 치수와 비교한다
  it.each([
    ["bedroom-1", 3.02, 3.72], ["bedroom-2", 3.02, 3.57], ["bedroom-3", 3.62, 2.87],
    ["kitchen", 3.22, 2.97], ["dressing", 1.77, 1.72], ["utility", 2.02, 1.72],
  ])("%s의 크기가 적힌 치수와 10 cm 안에서 맞는다", (id, width, depth) => {
    const inner = rooms.find((room) => room.id === id)?.inner;
    expect(Math.abs((inner?.width ?? 0) - width)).toBeLessThan(0.1);
    expect(Math.abs((inner?.depth ?? 0) - depth)).toBeLessThan(0.1);
  });

  it("바깥벽을 뺀 면적으로도 같은 기준의 크기를 구한다", () => {
    const edges = (homeplan: typeof floorplan) => homeplan.walls.filter((wall) => homeplan.rooms.filter(({ boundary }) =>
      boundary.some((id, i) => [id, boundary[(i + 1) % boundary.length]].sort().join() === [wall.from, wall.to].sort().join())).length === 1);
    const inner = buildHome({ ...draft, areaBasis: "inner" });
    const outerLength = edges(inner).reduce((sum, { from, to }) => {
      const [a, b] = [getNode(inner, from), getNode(inner, to)];
      return sum + Math.hypot(a[0] - b[0], a[1] - b[1]);
    }, 0);
    expect(inner.nominalAreaSqm - (outerLength * 0.15) / 2 + 0.15 ** 2).toBeCloseTo(draft.areaSqm, 0);
  });

  it("꺾인 거실은 가로세로 대신 면적만 알려 주고 이름표를 방 안에 둔다", () => {
    const living = rooms.find(({ id }) => id === "living");
    expect(living?.inner).toBeNull();
    expect(living?.labelAt[0]).toBeGreaterThan(living?.bounds.min[0] ?? 0);
  });
});

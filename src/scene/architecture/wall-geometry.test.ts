import type { BufferGeometry } from "three";
import { describe, expect, it } from "vitest";
import { buildWallShape } from "@/domain/floorplan/wall-shape";
import { createTestFloorplan } from "@/domain/test-floorplan";
import { buildWallGeometry } from "./wall-geometry";

const geometryOf = (wallId: string): BufferGeometry => {
  const floorplan = createTestFloorplan();
  const wall = floorplan.walls.find((candidate) => candidate.id === wallId);
  if (!wall) throw new Error(wallId);
  return buildWallGeometry(buildWallShape(floorplan, wall).prisms);
};

/** 부호 있는 부피. 삼각형이 모두 바깥을 향하면 실제 부피와 같다 */
function signedVolume(geometry: BufferGeometry): number {
  const p = geometry.getAttribute("position").array;
  let volume = 0;
  for (let i = 0; i < p.length; i += 9) {
    const [ax = 0, ay = 0, az = 0, bx = 0, by = 0, bz = 0, cx = 0, cy = 0, cz = 0] = p.slice(i, i + 9);
    volume += (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) / 6;
  }
  return volume;
}

describe("buildWallGeometry", () => {
  it("면이 바깥을 향하고 창문 부피만큼 줄어든다", () => {
    // 양 끝 마이터가 대칭이라 중심선 길이 4 m로 부피를 구할 수 있다
    expect(signedVolume(geometryOf("north"))).toBeCloseTo((4 * 2.4 - 1.2 * 1) * 0.2, 4);
  });

  it("정점과 법선이 모두 유한하다", () => {
    const geometry = geometryOf("south");
    expect([...geometry.getAttribute("position").array, ...geometry.getAttribute("normal").array].every(Number.isFinite)).toBe(true);
  });

  it("윗면 그룹의 법선은 위를 향한다", () => {
    const geometry = geometryOf("east");
    const caps = geometry.groups[1];
    expect(caps?.count).toBe(6);
    expect(geometry.getAttribute("normal").getY(caps?.start ?? 0)).toBeCloseTo(1);
  });
});

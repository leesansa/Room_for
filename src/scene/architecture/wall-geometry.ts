import { BufferAttribute, BufferGeometry } from "three";
import type { WallPrism } from "@/domain/floorplan/wall-shape";

type Vec3 = readonly [number, number, number];

/** 벽 기둥들을 하나의 형상으로 바꾼다. 머티리얼 그룹 0은 옆면, 1은 윗면(단면) */
export function buildWallGeometry(prisms: readonly WallPrism[]): BufferGeometry {
  const sides: number[] = [];
  const caps: number[] = [];
  const pushQuad = (target: number[], a: Vec3, b: Vec3, c: Vec3, d: Vec3): void => {
    target.push(...a, ...b, ...c, ...a, ...c, ...d);
  };

  for (const { quad, y0, y1 } of prisms) {
    const at = (i: number, y: number): Vec3 => {
      const [x, z] = quad[i % 4] ?? quad[0];
      return [x, y, z];
    };
    for (let i = 0; i < 4; i += 1) pushQuad(sides, at(i + 1, y0), at(i, y0), at(i, y1), at(i + 1, y1));
    pushQuad(sides, at(0, y0), at(1, y0), at(2, y0), at(3, y0));
    pushQuad(caps, at(0, y1), at(3, y1), at(2, y1), at(1, y1));
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array([...sides, ...caps]), 3));
  geometry.addGroup(0, sides.length / 3, 0);
  geometry.addGroup(sides.length / 3, caps.length / 3, 1);
  geometry.computeVertexNormals();
  return geometry;
}

import type { Vec2 } from "../schema/common";

export const degToRad = (deg: number): number => (deg * Math.PI) / 180;

/** three의 rotation.y와 같은 방향(위에서 볼 때 반시계)으로 돌린다. [x, z], 미터 */
export function rotateVec2([x, z]: Vec2, deg: number): Vec2 {
  const cos = Math.cos(degToRad(deg));
  const sin = Math.sin(degToRad(deg));
  return [x * cos + z * sin, -x * sin + z * cos];
}

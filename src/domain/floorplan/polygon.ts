import type { Vec2 } from "../schema/common";

/** 신발끈 공식. [x, z] 좌표에서 화면 기준 시계방향이면 양수 */
export function signedArea(points: readonly Vec2[]): number {
  return points.reduce((sum, [x, z], i) => {
    const [nextX, nextZ] = points[(i + 1) % points.length] ?? [x, z];
    return sum + (x * nextZ - nextX * z) / 2;
  }, 0);
}

export function isInsidePolygon([x, z]: Vec2, points: readonly Vec2[]): boolean {
  let isInside = false;
  points.forEach(([ax, az], i) => {
    const [bx, bz] = points[(i + 1) % points.length] ?? [ax, az];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) isInside = !isInside;
  });
  return isInside;
}

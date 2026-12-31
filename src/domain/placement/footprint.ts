import { LENGTH_EPSILON } from "../floorplan/tolerance";
import type { Vec2 } from "../schema/common";
import type { ResolvedItem } from "./resolve-items";
import { rotateVec2 } from "./rotation";

export type Footprint = readonly Vec2[];

export function getFootprint({ at, rotationDeg, asset }: ResolvedItem): Footprint {
  const { w, d } = asset.dimensions;
  const corners: Vec2[] = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
  return corners.map((corner) => {
    const [x, z] = rotateVec2(corner, rotationDeg);
    return [at[0] + x, at[1] + z];
  });
}

/** 볼록 다각형의 분리축 검사. 맞닿은 상태(거리 0)는 겹침이 아니다 */
export function areOverlapping(a: Footprint, b: Footprint): boolean {
  const hasGap = (polygon: Footprint): boolean => polygon.some(([ax, az], i) => {
    const [bx, bz] = polygon[(i + 1) % polygon.length] ?? [ax, az];
    const length = Math.hypot(bx - ax, bz - az);
    const project = (points: Footprint): number[] =>
      points.map(([x, z]) => (x * (bz - az) - z * (bx - ax)) / length);
    const pa = project(a);
    const pb = project(b);
    return Math.max(...pa) <= Math.min(...pb) + LENGTH_EPSILON || Math.max(...pb) <= Math.min(...pa) + LENGTH_EPSILON;
  });
  return !hasGap(a) && !hasGap(b);
}

/** 러그처럼 밟고 다니는 얇은 물건은 충돌에서 제외한다 */
const WALKABLE_HEIGHT = 0.03;
export const isWalkable = ({ asset }: ResolvedItem): boolean => asset.dimensions.h <= WALKABLE_HEIGHT;

/** 수평으로 겹치고 높이 구간도 겹칠 때만 충돌이다 */
export function areColliding(a: ResolvedItem, b: ResolvedItem): boolean {
  if (isWalkable(a) || isWalkable(b)) return false;
  const isVerticallyApart =
    a.elevation + a.asset.dimensions.h <= b.elevation + LENGTH_EPSILON ||
    b.elevation + b.asset.dimensions.h <= a.elevation + LENGTH_EPSILON;
  return !isVerticallyApart && areOverlapping(getFootprint(a), getFootprint(b));
}

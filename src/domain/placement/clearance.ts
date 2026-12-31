import { LENGTH_EPSILON } from "../floorplan/tolerance";
import type { Vec2 } from "../schema/common";
import type { Layout } from "../schema/layout";
import { type Footprint, getFootprint } from "./footprint";
import type { ResolvedItem } from "./resolve-items";

export type Clearance = { id: string; label: string; from: Vec2; to: Vec2; distance: number };

type Segment = { from: Vec2; to: Vec2 };
const lengthOf = ({ from, to }: Segment): number => Math.hypot(to[0] - from[0], to[1] - from[1]);
const middle = (a: Vec2, b: Vec2): Vec2 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

function closestOnEdge([x, z]: Vec2, [ax, az]: Vec2, [bx, bz]: Vec2): Vec2 {
  const [dx, dz] = [bx - ax, bz - az];
  const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
  return [ax + dx * t, az + dz * t];
}

/** 겹치지 않은 두 외곽 사이의 최단 선분. 나란히 마주 보면 마주 보는 구간의 가운데를 고른다 */
export function findShortestGap(a: Footprint, b: Footprint): Segment {
  const fromCorners = (corners: Footprint, edges: Footprint): Segment[] => corners.flatMap((from) =>
    edges.map((start, i) => ({ from, to: closestOnEdge(from, start, edges[(i + 1) % edges.length] ?? start) })));
  const candidates = [
    ...fromCorners(a, b),
    ...fromCorners(b, a).map(({ from, to }) => ({ from: to, to: from })),
  ].sort((one, other) => lengthOf(one) - lengthOf(other));
  const [shortest] = candidates;
  if (!shortest) throw new Error("외곽에 꼭짓점이 없습니다");

  const farthest = candidates
    .filter((candidate) => lengthOf(candidate) <= lengthOf(shortest) + LENGTH_EPSILON)
    .reduce((best, candidate) =>
      lengthOf({ from: shortest.from, to: candidate.from }) > lengthOf({ from: shortest.from, to: best.from }) ? candidate : best);
  return { from: middle(shortest.from, farthest.from), to: middle(shortest.to, farthest.to) };
}

/** 배치가 지정한 두 가구 사이의 최단 수평 간격을 잰다 */
export function measureClearances(items: readonly ResolvedItem[], specs: Layout["clearances"]): Clearance[] {
  const footprintOf = (itemId: string): Footprint => {
    const item = items.find(({ id }) => id === itemId);
    if (!item) throw new Error(`없는 가구입니다: ${itemId}`);
    return getFootprint(item);
  };
  return specs.map(({ label, betweenItemIds: [first, second] }) => {
    const gap = findShortestGap(footprintOf(first), footprintOf(second));
    return { id: `${first}:${second}`, label, ...gap, distance: lengthOf(gap) };
  });
}

/** 실제보다 넓게 말하지 않도록 내림한다 */
export const formatClearance = (distance: number): string => `${Math.floor(distance * 100 + LENGTH_EPSILON)} cm`;

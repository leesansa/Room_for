import { isInsidePolygon, signedArea } from "../floorplan/polygon";
import { type Bounds, getNode } from "../floorplan/wall-shape";
import type { Vec2 } from "../schema/common";
import type { Floorplan, Room } from "../schema/floorplan";
import { HOME_WALL_THICKNESS } from "./build-home";

export type RoomSize = {
  id: string;
  name: string;
  /** 벽 안쪽 면적 */
  areaSqm: number;
  /** 벽 안쪽 가로·세로. 네모난 방에만 있다 */
  inner: { width: number; depth: number } | null;
  bounds: Bounds;
  /** 방 안에 들어가는 가장 큰 사각형의 가운데. 꺾인 방에서도 이름표가 방 안에 놓인다 */
  labelAt: Vec2;
};

function findLargestRect(polygon: readonly Vec2[]): Bounds {
  const sortUnique = (values: number[]): number[] => [...new Set(values)].sort((a, b) => a - b);
  const xs = sortUnique(polygon.map(([x]) => x));
  const zs = sortUnique(polygon.map(([, z]) => z));
  const isFilled = ({ min, max }: Bounds): boolean => xs.every((x, i) => zs.every((z, j) => {
    const [nextX, nextZ] = [xs[i + 1], zs[j + 1]];
    if (nextX === undefined || nextZ === undefined || x < min[0] || nextX > max[0] || z < min[1] || nextZ > max[1]) return true;
    return isInsidePolygon([(x + nextX) / 2, (z + nextZ) / 2], polygon);
  }));
  const areaOf = ({ min, max }: Bounds): number => (max[0] - min[0]) * (max[1] - min[1]);
  return xs.flatMap((x0) => xs.filter((x1) => x1 > x0).flatMap((x1) => zs.flatMap((z0) => zs.filter((z1) => z1 > z0).map((z1): Bounds => ({ min: [x0, z0], max: [x1, z1] })))))
    .filter(isFilled)
    .reduce((best, rect) => (areaOf(rect) > areaOf(best) ? rect : best), { min: [0, 0], max: [0, 0] });
}

export function measureRoom(floorplan: Floorplan, { id, name, boundary }: Room): RoomSize {
  const polygon = boundary.map((nodeId) => getNode(floorplan, nodeId));
  const xs = polygon.map(([x]) => x);
  const zs = polygon.map(([, z]) => z);
  const bounds: Bounds = { min: [Math.min(...xs), Math.min(...zs)], max: [Math.max(...xs), Math.max(...zs)] };
  const width = bounds.max[0] - bounds.min[0];
  const depth = bounds.max[1] - bounds.min[1];
  const area = signedArea(polygon);
  const perimeter = polygon.reduce((sum, [x, z], i) => {
    const [nextX, nextZ] = polygon[(i + 1) % polygon.length] ?? [x, z];
    return sum + Math.abs(nextX - x) + Math.abs(nextZ - z);
  }, 0);
  const { min, max } = findLargestRect(polygon);
  return {
    id, name, bounds,
    // 직각으로 꺾인 방이면 모양과 관계없이 맞는 식이다
    areaSqm: area - (perimeter * HOME_WALL_THICKNESS) / 2 + HOME_WALL_THICKNESS ** 2,
    inner: Math.abs(width * depth - area) < 1e-6 ? { width: width - HOME_WALL_THICKNESS, depth: depth - HOME_WALL_THICKNESS } : null,
    labelAt: [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2],
  };
}

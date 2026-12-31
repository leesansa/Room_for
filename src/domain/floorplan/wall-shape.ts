import type { Vec2 } from "../schema/common";
import type { Floorplan, Opening, Wall } from "../schema/floorplan";
import { nearlyEqual } from "./tolerance";

/** 바닥 사각형을 y0~y1 높이로 세운 기둥. quad 순서: 시작 왼쪽, 끝 왼쪽, 끝 오른쪽, 시작 오른쪽 */
export type WallPrism = { quad: readonly [Vec2, Vec2, Vec2, Vec2]; y0: number; y1: number };

export type WallFrame = {
  wall: Wall;
  start: Vec2;
  /** 시작 → 끝 단위 벡터 */
  dir: Vec2;
  /** 진행 방향의 왼쪽 단위 법선 */
  left: Vec2;
  length: number;
};

export type WallShape = WallFrame & { prisms: WallPrism[] };

export function getNode(floorplan: Floorplan, nodeId: string): Vec2 {
  const node = floorplan.nodes[nodeId];
  if (!node) throw new Error(`없는 노드입니다: ${nodeId}`);
  return node;
}

export function getWallFrame(floorplan: Floorplan, wall: Wall): WallFrame {
  const start = getNode(floorplan, wall.from);
  const end = getNode(floorplan, wall.to);
  const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
  const dir: Vec2 = [(end[0] - start[0]) / length, (end[1] - start[1]) / length];
  return { wall, start, dir, left: [dir[1], -dir[0]], length };
}

/** 벽 로컬 좌표(시작점에서의 거리, 왼쪽으로의 거리)를 [x, z]로 바꾼다 */
export function wallPoint({ start, dir, left }: WallFrame, along: number, toLeft: number): Vec2 {
  return [start[0] + dir[0] * along + left[0] * toLeft, start[1] + dir[1] * along + left[1] * toLeft];
}

const dot = (a: Vec2, b: Vec2): number => a[0] * b[0] + a[1] * b[1];

/**
 * 노드에서 벽 양쪽 면을 얼마나 줄일지 구한다. 음수는 바깥으로 늘린다는 뜻이다.
 * 압출 전에 인접 벽의 오프셋 선과 교차시켜, 두께가 달라도 틈과 겹침이 없게 한다.
 * @param inward 노드에서 벽 안쪽으로 향하는 단위 벡터
 */
function trimAtNode(floorplan: Floorplan, frame: WallFrame, nodeId: string, inward: Vec2): { left: number; right: number } {
  const neighbors = floorplan.walls
    .filter((other) => other.id !== frame.wall.id && (other.from === nodeId || other.to === nodeId))
    .map((other) => {
      const otherFrame = getWallFrame(floorplan, other);
      const sign = other.from === nodeId ? 1 : -1;
      const away: Vec2 = [otherFrame.dir[0] * sign, otherFrame.dir[1] * sign];
      return { away, thickness: other.thickness };
    });
  const crossing = neighbors.filter(({ away }) => nearlyEqual(dot(away, inward), 0));
  const isThrough = crossing.length < neighbors.length;
  const [first] = crossing;

  // 십자 접합에서는 X축 벽이 관통하고 Z축 벽이 끊긴다
  if (!first || (isThrough && (crossing.length === 1 || !nearlyEqual(inward[0], 0)))) return { left: 0, right: 0 };

  const half = first.thickness / 2;
  if (crossing.length === 2) return { left: half, right: half };
  return dot(first.away, frame.left) > 0 ? { left: half, right: -half } : { left: -half, right: half };
}

const sillOf = (opening: Opening): number => (opening.type === "window" ? opening.sillHeight : 0);

/** 벽 하나를 개구부를 비운 기둥들로 나눈다. 3D 벽과 2D 도면이 이 결과를 함께 쓴다 */
export function buildWallShape(floorplan: Floorplan, wall: Wall): WallShape {
  const frame = getWallFrame(floorplan, wall);
  const { dir, length } = frame;
  const startTrim = trimAtNode(floorplan, frame, wall.from, dir);
  const endTrim = trimAtNode(floorplan, frame, wall.to, [-dir[0], -dir[1]]);
  const half = wall.thickness / 2;
  const height = floorplan.ceilingHeight;

  type Edge = { left: number; right: number };
  const straight = (along: number): Edge => ({ left: along, right: along });
  const prism = (a: Edge, b: Edge, y0: number, y1: number): WallPrism => ({
    quad: [
      wallPoint(frame, a.left, half), wallPoint(frame, b.left, half),
      wallPoint(frame, b.right, -half), wallPoint(frame, a.right, -half),
    ],
    y0, y1,
  });

  const prisms: WallPrism[] = [];
  let cursor: Edge = startTrim;
  for (const opening of [...wall.openings].sort((a, b) => a.offset - b.offset)) {
    const open = straight(opening.offset);
    const close = straight(opening.offset + opening.width);
    const sill = sillOf(opening);
    prisms.push(prism(cursor, open, 0, height));
    if (sill > 0) prisms.push(prism(open, close, 0, sill));
    if (sill + opening.height < height) prisms.push(prism(open, close, sill + opening.height, height));
    cursor = close;
  }
  prisms.push(prism(cursor, { left: length - endTrim.left, right: length - endTrim.right }, 0, height));
  return { ...frame, prisms };
}

export type Bounds = { min: Vec2; max: Vec2 };

/** 노드 외곽(벽 중심선)의 경계 상자 */
export function getFloorplanBounds(floorplan: Floorplan): Bounds {
  const nodes = Object.values(floorplan.nodes);
  const xs = nodes.map(([x]) => x);
  const zs = nodes.map(([, z]) => z);
  return { min: [Math.min(...xs), Math.min(...zs)], max: [Math.max(...xs), Math.max(...zs)] };
}

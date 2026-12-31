import { type ReactNode, useMemo } from "react";
import { buildWallShape, getFloorplanBounds, wallPoint, type WallShape } from "@/domain/floorplan/wall-shape";
import { type Clearance, formatClearance } from "@/domain/placement/clearance";
import { isWalkable } from "@/domain/placement/footprint";
import type { ResolvedItem } from "@/domain/placement/resolve-items";
import type { Vec2 } from "@/domain/schema/common";
import type { Floorplan, Opening } from "@/domain/schema/floorplan";
import { buildFurnitureParts } from "@/scene/furniture/parts";

/** 도면 1 m를 SVG 100 단위로 그린다 */
const SCALE = 100;
/** 평면도가 벽을 자르는 높이. 이 위에 걸린 가구는 점선으로 그린다 */
const CUT_HEIGHT = 1.2;
const DIMENSION_GAP = 42;
/** 오른쪽은 바깥으로 열리는 현관문의 궤적까지 담는다 */
const PADDING = { left: 98, right: 102, top: 14, bottom: 64 };
/** 이보다 넓은 집은 도면이 작게 그려지므로 글자와 여백을 그만큼 키운다 */
const TEXT_BASE_WIDTH = 700;

/** 바깥으로 열리는 현관문의 궤적과 치수선이 겹치지 않게 띄우는 거리 */
const DOOR_GAP = 100;

const px = (value: number): number => Math.round(value * SCALE * 10) / 10;
/** 뺄셈에서 생기는 소수 오차를 지운다. 10 m부터는 글자가 벽에 닿지 않게 한 자리만 적는다 */
const formatMeters = (value: number): string => (value < 10 ? `${Math.round(value * 100) / 100} m` : `${value.toFixed(1)} m`);
const toPoint = ([x, z]: Vec2): string => `${px(x)},${px(z)}`;

type FloorplanSvgProps = {
  floorplan: Floorplan;
  items: readonly ResolvedItem[];
  clearances: readonly Clearance[];
  selectedItemId: string | null;
  /** 방 이름을 적을 자리. 방이 하나인 도면에는 쓰지 않는다 */
  roomLabels?: readonly { id: string; name: string; labelAt: Vec2 }[];
  label: string;
  className?: string;
  /** 도면 위에 겹쳐 그리는 조작 요소. 1단위가 1 cm다 */
  children?: ReactNode;
};

export function FloorplanSvg({ floorplan, items, clearances, selectedItemId, roomLabels = [], label, className, children }: FloorplanSvgProps) {
  const walls = useMemo(() => floorplan.walls.map((wall) => buildWallShape(floorplan, wall)), [floorplan]);
  // 아래에 있는 것부터 그려야 러그가 의자를 가리지 않는다
  const stacked = useMemo(() => {
    const getOrder = (item: ResolvedItem): number => (isWalkable(item) ? -1 : item.elevation);
    return [...items].sort((a, b) => getOrder(a) - getOrder(b));
  }, [items]);
  const { min, max } = getFloorplanBounds(floorplan);
  const [x0, z0, x1, z1] = [px(min[0]), px(min[1]), px(max[0]), px(max[1])];
  const width = x1 - x0;
  const depth = z1 - z0;
  const textScale = Math.max(1, width / TEXT_BASE_WIDTH);
  const getDoorGap = (axis: 0 | 1, edge: number): number => (walls.some(({ wall, start, dir }) =>
    start[axis] === edge && dir[axis] === 0 && wall.openings.some(({ type }) => type === "door")) ? DOOR_GAP : 0);
  const bottomGap = getDoorGap(1, max[1]);
  const leftGap = getDoorGap(0, min[0]);
  const bottom = z1 + DIMENSION_GAP * textScale + bottomGap;
  const left = x0 - DIMENSION_GAP * textScale - leftGap;
  const padding = { ...PADDING, left: PADDING.left * textScale, bottom: PADDING.bottom * textScale };

  return (
    <svg
      viewBox={`${x0 - padding.left - leftGap} ${z0 - padding.top} ${width + padding.left + padding.right + leftGap} ${depth + padding.top + padding.bottom + bottomGap}`}
      // img 안의 단추는 스크린리더가 읽지 않는다
      role={children ? "group" : "img"}
      aria-label={label}
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinejoin="round"
    >
      {stacked.map((item) => <PlanItem key={item.id} item={item} isSelected={item.id === selectedItemId} />)}
      {walls.map((shape) => (
        <g key={shape.wall.id}>
          {shape.prisms.filter(({ y0, y1 }) => y0 <= CUT_HEIGHT && CUT_HEIGHT < y1).map(({ quad }) => (
            <polygon key={quad.map(toPoint).join(" ")} points={quad.map(toPoint).join(" ")} fill="currentColor" strokeWidth={0.5} />
          ))}
          {shape.wall.openings.map((opening) => <PlanOpening key={opening.id} opening={opening} shape={shape} />)}
        </g>
      ))}
      {clearances.map((clearance) => <PlanClearance key={clearance.id} clearance={clearance} />)}
      {roomLabels.map(({ id, name, labelAt }) => (
        <text key={id} x={px(labelAt[0])} y={px(labelAt[1]) + 9 * textScale} textAnchor="middle" fontSize={24 * textScale} fontWeight={700} fill="currentColor" stroke="none">{name}</text>
      ))}
      <g strokeWidth={2.4}>
        <path d={`M${x0} ${bottom}H${x1}M${x0} ${bottom - 8}v16M${x1} ${bottom - 8}v16M${left} ${z0}V${z1}M${left - 8} ${z0}h16M${left - 8} ${z1}h16`} />
        <DimensionText x={x0 + width / 2} y={bottom} scale={textScale} text={formatMeters(max[0] - min[0])} />
        <DimensionText x={left - 10} y={z0 + depth / 2} scale={textScale} text={formatMeters(max[1] - min[1])} />
      </g>
      {children}
    </svg>
  );
}

function PlanClearance({ clearance: { from, to, distance } }: { clearance: Clearance }) {
  return (
    <g>
      <path d={`M${toPoint(from)}L${toPoint(to)}`} strokeWidth={2.4} />
      {[from, to].map((end) => <circle key={toPoint(end)} cx={px(end[0])} cy={px(end[1])} r={4} fill="currentColor" stroke="none" />)}
      <text
        x={px((from[0] + to[0]) / 2)}
        y={px((from[1] + to[1]) / 2) + 7}
        textAnchor="middle"
        fontSize={21}
        fontWeight={800}
        fill="currentColor"
        stroke="var(--color-surface)"
        strokeWidth={8}
        paintOrder="stroke"
      >
        {formatClearance(distance)}
      </text>
    </g>
  );
}

function DimensionText({ x, y, scale, text }: { x: number; y: number; scale: number; text: string }) {
  return (
    <g stroke="none" transform={`translate(${x} ${y}) scale(${scale})`}>
      <rect x={-42} y={-16} width={84} height={32} fill="var(--color-surface)" />
      <text y={9} textAnchor="middle" fontSize={26} fontWeight={800} fill="currentColor">{text}</text>
    </g>
  );
}

/** 3D 가구와 같은 부품을 위에서 본 모습으로 그려 두 화면이 어긋나지 않게 한다 */
function PlanItem({ item, isSelected }: { item: ResolvedItem; isSelected: boolean }) {
  const { w, d } = item.asset.dimensions;
  // SVG의 양의 회전은 시계방향이라 부호가 반대다
  const transform = `translate(${toPoint(item.at)}) rotate(${-item.rotationDeg})`;
  const strokeWidth = isSelected ? 4 : undefined;
  if (item.elevation >= CUT_HEIGHT) {
    return <rect strokeWidth={strokeWidth} transform={transform} x={px(-w / 2)} y={px(-d / 2)} width={px(w)} height={px(d)} strokeDasharray="5 4" />;
  }
  const parts = buildFurnitureParts(item.asset)
    .map((part) => ({ ...part, top: part.at[1] + part.size[1] }))
    .sort((a, b) => a.top - b.top);
  return (
    <g transform={transform} strokeWidth={strokeWidth} fill={isSelected ? "var(--color-surface-muted)" : "var(--color-surface)"}>
      {parts.map(({ kind, size, at }, i) => kind === "box"
        ? <rect key={i} x={px(at[0] - size[0] / 2)} y={px(at[2] - size[2] / 2)} width={px(size[0])} height={px(size[2])} rx={2} />
        : <ellipse key={i} cx={px(at[0])} cy={px(at[2])} rx={px(size[0] / 2)} ry={px(size[2] / 2)} />)}
    </g>
  );
}

function PlanOpening({ opening, shape }: { opening: Opening; shape: WallShape }) {
  const half = shape.wall.thickness / 2;
  const { offset, width } = opening;
  const end = offset + width;
  if (opening.type === "window") {
    const line = (toLeft: number): string => `M${toPoint(wallPoint(shape, offset, toLeft))}L${toPoint(wallPoint(shape, end, toLeft))}`;
    return <path d={[-half, 0, half].map(line).join("")} />;
  }
  if (opening.type === "passage") return null;
  const side = opening.swing === "left" ? 1 : -1;
  const [hingeAt, latchAt] = opening.hinge === "start" ? [offset, end] : [end, offset];
  const hinge = wallPoint(shape, hingeAt, side * half);
  const tip = wallPoint(shape, hingeAt, side * (half + width));
  const latch = wallPoint(shape, latchAt, side * half);
  // 화면 좌표에서 문 끝 → 잠금쪽이 시계방향인지에 따라 호의 방향이 정해진다
  const cross = (tip[0] - hinge[0]) * (latch[1] - hinge[1]) - (tip[1] - hinge[1]) * (latch[0] - hinge[0]);
  return (
    <path d={`M${toPoint(hinge)}L${toPoint(tip)}A${px(width)} ${px(width)} 0 0 ${cross > 0 ? 1 : 0} ${toPoint(latch)}`} />
  );
}

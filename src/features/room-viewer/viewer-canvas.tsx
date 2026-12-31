import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { type RefObject, useCallback, useEffect, useMemo, useRef } from "react";
import { NeutralToneMapping } from "three";
import { getViewSide } from "@/domain/floorplan/view-side";
import { getFloorplanBounds } from "@/domain/floorplan/wall-shape";
import { type Clearance, formatClearance } from "@/domain/placement/clearance";
import type { ResolvedItem } from "@/domain/placement/resolve-items";
import type { Floorplan } from "@/domain/schema/floorplan";
import type { RoomVariant } from "@/domain/schema/room-bundle";
import { type Anchor, AnchorProjector } from "@/scene/annotations/anchor-projector";
import { RoomShell } from "@/scene/architecture/room-shell";
import { type CameraHandle, DollhouseCamera } from "@/scene/camera/dollhouse-camera";
import { FurnitureLayer } from "@/scene/furniture/furniture-layer";
import { RoomLighting } from "@/scene/lighting/room-lighting";

export type StageStatus = "loading" | "ready" | "lost" | "failed";
export type StageHandle = CameraHandle;

const MAX_DPR = 1.5;

type ViewerCanvasProps = {
  floorplan: Floorplan;
  variant: RoomVariant;
  items: readonly ResolvedItem[];
  clearances: readonly Clearance[];
  selectedItemId: string | null;
  onSelectItem: (itemId: string | null) => void;
  isMotionReduced: boolean;
  onStatusChange: (status: StageStatus) => void;
  stageRef: RefObject<StageHandle | null>;
};

/** 러그 윗면 높이. 치수선 끝이 가구 밑동에 닿아 보인다 */
const CLEARANCE_HEIGHT = 0.02;

/** 라벨이 가리킬 지점. 물건 윗면 가까이를 짚는다 */
const toAnchor = (item: ResolvedItem): Anchor["at"] => [item.at[0], item.elevation + item.asset.dimensions.h * 0.9, item.at[1]];

export function ViewerCanvas({ floorplan, variant, items, clearances, selectedItemId, onSelectItem, isMotionReduced, onStatusChange, stageRef }: ViewerCanvasProps) {
  const { preset, layout } = variant;
  const viewSide = getViewSide(floorplan);
  const center = useMemo(() => {
    const { min, max } = getFloorplanBounds(floorplan);
    return [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2] as const;
  }, [floorplan]);
  const anchors = useMemo(() => layout.labels.flatMap(({ itemId }): Anchor[] => {
    const item = items.find(({ id }) => id === itemId);
    return item ? [{ id: itemId, at: toAnchor(item) }] : [];
  }), [layout, items]);

  // 프레임마다 바뀌는 좌표라서 상태가 아니라 DOM을 직접 바꾼다
  const markers = useRef(new Map<string, SVGGElement>());
  const boxes = useRef(new Map<string, HTMLSpanElement>());
  const handleProject = useCallback((id: string, xPx: number, yPx: number) => {
    const marker = markers.current.get(id);
    const box = boxes.current.get(id);
    const line = marker?.querySelector("line");
    const dot = marker?.querySelector("circle");
    if (!box || !line || !dot) return;
    line.setAttribute("x1", String(box.offsetLeft + box.offsetWidth / 2));
    line.setAttribute("y1", String(box.offsetTop + box.offsetHeight));
    for (const [element, x, y] of [[line, "x2", "y2"], [dot, "cx", "cy"]] as const) {
      element.setAttribute(x, String(xPx));
      element.setAttribute(y, String(yPx));
    }
  }, []);

  // 나머지 간격은 가구에 가려 엉뚱한 가구의 치수로 읽히므로 2D 도면과 표에만 둔다
  const [clearance] = clearances;
  const clearanceEnds = useMemo((): Anchor[] => (clearance ? [
    { id: "from", at: [clearance.from[0], CLEARANCE_HEIGHT, clearance.from[1]] },
    { id: "to", at: [clearance.to[0], CLEARANCE_HEIGHT, clearance.to[1]] },
  ] : []), [clearance]);
  const clearanceLine = useRef<SVGLineElement>(null);
  const badge = useRef<HTMLSpanElement>(null);
  const handleProjectClearance = useCallback((id: string, xPx: number, yPx: number) => {
    const line = clearanceLine.current;
    if (!line || !badge.current) return;
    const suffix = id === "from" ? "1" : "2";
    line.setAttribute(`x${suffix}`, String(xPx));
    line.setAttribute(`y${suffix}`, String(yPx));
    if (id === "from") return;
    // 시작점이 항상 먼저 갱신되므로 끝점에서 가운데를 정한다
    const x = (Number(line.getAttribute("x1")) + xPx) / 2;
    const y = (Number(line.getAttribute("y1")) + yPx) / 2;
    badge.current.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
  }, []);

  return (
    <>
      <Canvas
        orthographic
        shadows="percentage"
        frameloop="demand"
        dpr={[1, MAX_DPR]}
        gl={{ toneMapping: NeutralToneMapping }}
        // 세로 스와이프는 페이지 스크롤에 양보한다
        style={{ touchAction: "pan-y", cursor: "grab" }}
        aria-label={`${preset.title} 배치로 꾸민 ${floorplan.name} 3D 화면`}
        role="img"
        onPointerMissed={() => onSelectItem(null)}
      >
        <DollhouseCamera floorplan={floorplan} isMotionReduced={isMotionReduced} handleRef={stageRef} />
        <RoomLighting time={preset.defaultTime} center={center} viewSide={viewSide} />
        <RoomShell floorplan={floorplan} palette={preset.palette} onWallTap={() => onSelectItem(null)} />
        {/* 좌우가 뒤집히면 벽이 바로 바뀌므로, 가구도 방을 가로지르지 않고 새로 놓는다 */}
        <FurnitureLayer
          key={viewSide}
          items={items}
          hiddenWallIds={floorplan.cutawayWallIds}
          accentColor={preset.palette.accentColor}
          isMotionReduced={isMotionReduced}
          selectedItemId={selectedItemId}
          onSelectItem={onSelectItem}
        />
        <AnchorProjector anchors={anchors} onProject={handleProject} />
        <AnchorProjector anchors={clearanceEnds} onProject={handleProjectClearance} />
        <ContextMonitor onStatusChange={onStatusChange} />
      </Canvas>
      <div className="pointer-events-none absolute inset-0 text-ink" aria-hidden="true">
        <svg className="absolute inset-0 size-full">
          {clearance && <line ref={clearanceLine} stroke="currentColor" strokeWidth={2.5} strokeDasharray="5 4" />}
          {layout.labels.map(({ itemId }) => (
            <g key={itemId} ref={(element) => { if (element) markers.current.set(itemId, element); else markers.current.delete(itemId); }}>
              <line stroke="currentColor" strokeWidth={2.5} />
              <circle r={6} fill="currentColor" stroke="var(--color-surface)" strokeWidth={2.5} />
            </g>
          ))}
        </svg>
        {clearance && (
          <span ref={badge} className="absolute top-0 left-0 rounded-full bg-accent px-2 py-0.5 text-xs font-bold whitespace-nowrap text-surface lg:px-3 lg:py-1 lg:text-base">
            {formatClearance(clearance.distance)}
          </span>
        )}
        {layout.labels.map(({ itemId, text }, i) => (
          <span
            key={itemId}
            ref={(element) => { if (element) boxes.current.set(itemId, element); else boxes.current.delete(itemId); }}
            className={`absolute top-[4%] rounded-lg border-2 border-accent bg-surface px-3 py-1.5 text-sm font-bold lg:top-[6%] lg:px-5 lg:py-2.5 lg:text-xl ${(i === 0) === (viewSide === 1) ? "left-[5%] lg:left-[10%]" : "right-[5%] lg:right-[14%]"}`}
          >
            {text}
          </span>
        ))}
      </div>
    </>
  );
}

/** 첫 정상 렌더와 컨텍스트 손실·복원을 알린다 */
function ContextMonitor({ onStatusChange }: { onStatusChange: (status: StageStatus) => void }) {
  const gl = useThree((state) => state.gl);
  const invalidate = useThree((state) => state.invalidate);
  const isWaitingFrame = useRef(true);
  const checkId = useRef(0);

  useEffect(() => {
    // StrictMode가 확인을 취소했더라도 다시 마운트되면 처음부터 기다린다
    isWaitingFrame.current = true;
    return () => cancelAnimationFrame(checkId.current);
  }, []);

  useEffect(() => {
    const canvas = gl.domElement;
    const handleLost = (): void => onStatusChange("lost");
    const handleRestored = (): void => {
      isWaitingFrame.current = true;
      invalidate();
    };
    canvas.addEventListener("webglcontextlost", handleLost);
    canvas.addEventListener("webglcontextrestored", handleRestored);
    return () => {
      canvas.removeEventListener("webglcontextlost", handleLost);
      canvas.removeEventListener("webglcontextrestored", handleRestored);
    };
  }, [gl, invalidate, onStatusChange]);

  useFrame(() => {
    if (!isWaitingFrame.current || gl.getContext().isContextLost()) return;
    isWaitingFrame.current = false;
    // useFrame은 그리기 직전에 불리므로, 다음 프레임에 실제로 그려졌는지 확인한다
    checkId.current = requestAnimationFrame(() => {
      if (!gl.getContext().isContextLost() && gl.info.render.calls > 0) onStatusChange("ready");
    });
  });
  return null;
}

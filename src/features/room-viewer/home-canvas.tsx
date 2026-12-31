import { Canvas } from "@react-three/fiber";
import { useCallback, useMemo, useRef } from "react";
import { NeutralToneMapping } from "three";
import { isInsidePolygon } from "@/domain/floorplan/polygon";
import { getFloorplanBounds, getNode } from "@/domain/floorplan/wall-shape";
import type { RoomSize } from "@/domain/home/room-size";
import type { ResolvedItem } from "@/domain/placement/resolve-items";
import type { Vec2 } from "@/domain/schema/common";
import type { Floorplan } from "@/domain/schema/floorplan";
import { type Anchor, AnchorProjector } from "@/scene/annotations/anchor-projector";
import { HomeShell } from "@/scene/architecture/home-shell";
import { DollhouseCamera } from "@/scene/camera/dollhouse-camera";
import { ContextMonitor } from "@/scene/context-monitor";
import { FurnitureLayer } from "@/scene/furniture/furniture-layer";
import { RoomLighting } from "@/scene/lighting/room-lighting";
import type { StageCanvasProps } from "./components/stage-frame";

const MAX_DPR = 1.5;
const ACCENT_COLOR = "#33507f";
/** 안쪽 방이 벽에 가리지 않도록 창턱 조금 위에서 자른다 */
const CUT_HEIGHT = 1.1;
/** 고른 방 둘레로 함께 보여 줄 거리. 작은 방도 어디에 붙어 있는지 알 수 있다 */
const FOCUS_MARGIN = 0.6;

type HomeCanvasProps = StageCanvasProps & {
  floorplan: Floorplan;
  rooms: readonly RoomSize[];
  items: readonly ResolvedItem[];
  selectedRoomId: string | null;
  onSelectRoom: (roomId: string | null) => void;
};

export function HomeCanvas({ floorplan, rooms, items, selectedRoomId, onSelectRoom, isMotionReduced, onStatusChange, stageRef }: HomeCanvasProps) {
  const cutHome = useMemo((): Floorplan => ({ ...floorplan, ceilingHeight: CUT_HEIGHT }), [floorplan]);
  const whole = useMemo(() => getFloorplanBounds(floorplan), [floorplan]);
  const { min, max } = whole;
  const focus = useMemo(() => {
    const bounds = rooms.find(({ id }) => id === selectedRoomId)?.bounds;
    return bounds ? {
      min: [bounds.min[0] - FOCUS_MARGIN, bounds.min[1] - FOCUS_MARGIN] as Vec2,
      max: [bounds.max[0] + FOCUS_MARGIN, bounds.max[1] + FOCUS_MARGIN] as Vec2,
    } : whole;
  }, [rooms, selectedRoomId, whole]);
  const anchors = useMemo(() => rooms.map(({ id, labelAt }): Anchor => ({ id, at: [labelAt[0], CUT_HEIGHT, labelAt[1]] })), [rooms]);

  /** 가구를 눌러도 바닥을 누른 것처럼 그 방을 고른다 */
  const handleSelectItem = (itemId: string): void => {
    const at = items.find(({ id }) => id === itemId)?.at;
    const room = at && floorplan.rooms.find(({ boundary }) => isInsidePolygon(at, boundary.map((id) => getNode(floorplan, id))));
    if (room) onSelectRoom(room.id);
  };

  // 프레임마다 바뀌는 좌표라서 상태가 아니라 DOM을 직접 바꾼다
  const labels = useRef(new Map<string, HTMLSpanElement>());
  const handleProject = useCallback((id: string, xPx: number, yPx: number) => {
    const label = labels.current.get(id);
    if (label) label.style.transform = `translate(${xPx}px, ${yPx}px) translate(-50%, -50%)`;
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
        aria-label={`${floorplan.name} 3D 화면`}
        role="img"
        onPointerMissed={() => onSelectRoom(null)}
      >
        <DollhouseCamera
          floorplan={cutHome}
          focus={focus}
          isMotionReduced={isMotionReduced}
          handleRef={stageRef}
        />
        <RoomLighting
          time="morning"
          center={[(min[0] + max[0]) / 2, (min[1] + max[1]) / 2]}
          viewSide={1}
          shadowExtent={Math.hypot(max[0] - min[0], max[1] - min[1]) / 2}
        />
        <HomeShell floorplan={cutHome} onSelectRoom={onSelectRoom} />
        <FurnitureLayer items={items} hiddenWallIds={[]} accentColor={ACCENT_COLOR} isMotionReduced={isMotionReduced} selectedItemId={null} onSelectItem={handleSelectItem} />
        <AnchorProjector anchors={anchors} onProject={handleProject} />
        <ContextMonitor onStatusChange={onStatusChange} />
      </Canvas>
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        {rooms.map(({ id, name }) => (
          <span
            key={id}
            ref={(element) => { if (element) labels.current.set(id, element); else labels.current.delete(id); }}
            className={`absolute top-0 left-0 rounded-full px-1.5 py-0.5 text-[0.6875rem] font-bold whitespace-nowrap lg:px-3 lg:py-1 lg:text-base ${id === selectedRoomId ? "bg-accent text-surface" : "bg-surface/85 text-ink"}`}
          >
            {name}
          </span>
        ))}
      </div>
    </>
  );
}

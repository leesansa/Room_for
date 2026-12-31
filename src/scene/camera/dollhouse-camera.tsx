import { useFrame, useThree } from "@react-three/fiber";
import { type RefObject, useEffect, useImperativeHandle, useRef } from "react";
import { MathUtils, OrthographicCamera } from "three";
import { getViewSide } from "@/domain/floorplan/view-side";
import { type Bounds, getFloorplanBounds } from "@/domain/floorplan/wall-shape";
import { degToRad } from "@/domain/placement/rotation";
import type { Floorplan } from "@/domain/schema/floorplan";

const DEFAULT_AZIMUTH_DEG = 45;
/** 이 범위 안에서는 항상 남쪽과 들여다보는 쪽(동쪽, 뒤집은 방은 서쪽) 벽만 실내를 가리므로 숨길 벽이 고정된다 (docs/06 §4) */
const AZIMUTH_LIMIT_DEG = 35;
const ELEVATION_RAD = degToRad(35);
const CAMERA_DISTANCE = 20;
const DRAG_DEG_PER_PX = 0.3;
const ROTATE_DAMPING = 9;
const SETTLE_EPSILON_DEG = 0.05;
const SETTLE_EPSILON_M = 0.005;
const SETTLE_EPSILON_ZOOM = 0.002;
const MAX_FRAME_DELTA_S = 1 / 30;
const FRAME_PADDING = 0.9;

export type CameraHandle = { rotateBy: (deltaDeg: number) => void };
type DollhouseCameraProps = {
  floorplan: Floorplan;
  /** 크게 볼 영역. 바뀌면 부드럽게 다가가고, 없으면 도면 전체를 바로 맞춘다 */
  focus?: Bounds;
  isMotionReduced: boolean;
  handleRef: RefObject<CameraHandle | null>;
};

const clampAzimuth = (deg: number, baseDeg: number): number =>
  MathUtils.clamp(deg, baseDeg - AZIMUTH_LIMIT_DEG, baseDeg + AZIMUTH_LIMIT_DEG);

export function DollhouseCamera({ floorplan, focus, isMotionReduced, handleRef }: DollhouseCameraProps) {
  const invalidate = useThree((state) => state.invalidate);
  const element = useThree((state) => state.gl.domElement);
  const size = useThree((state) => state.size);
  const baseDeg = DEFAULT_AZIMUTH_DEG * getViewSide(floorplan);
  const current = useRef(baseDeg);
  const goal = useRef(baseDeg);

  const { min, max } = focus ?? getFloorplanBounds(floorplan);
  const spanX = max[0] - min[0];
  const spanZ = max[1] - min[1];
  const height = floorplan.ceilingHeight;
  // 어느 각도에서도 잘리지 않도록 평면 대각선을 기준으로 맞춘다
  const diagonal = Math.hypot(spanX, spanZ);
  const zoom = FRAME_PADDING * Math.min(
    size.width / diagonal,
    size.height / (height * Math.cos(ELEVATION_RAD) + diagonal * Math.sin(ELEVATION_RAD)),
  );
  const centerX = (min[0] + max[0]) / 2;
  const centerZ = (min[1] + max[1]) / 2;

  const view = useRef({ x: centerX, z: centerZ, zoom });
  // 처음 열거나 화면 크기가 바뀔 때는 바로 맞추고, 볼 영역이 바뀔 때만 다가간다
  const lastFocus = useRef(focus);
  const isApproaching = useRef(false);
  useEffect(() => {
    if (lastFocus.current === focus) return;
    lastFocus.current = focus;
    isApproaching.current = true;
    invalidate();
  }, [focus, invalidate]);

  useImperativeHandle(handleRef, () => ({
    rotateBy: (deltaDeg) => {
      goal.current = clampAzimuth(goal.current + deltaDeg, baseDeg);
      invalidate();
    },
  }), [baseDeg, invalidate]);

  // 방이 뒤집히면 숨기는 벽이 바뀌므로 돌아가는 장면 없이 바로 반대편에서 본다
  useEffect(() => {
    goal.current = clampAzimuth(goal.current, baseDeg);
    if (current.current * baseDeg < 0) current.current = goal.current = baseDeg;
    invalidate();
  }, [baseDeg, invalidate]);

  useEffect(() => invalidate(), [zoom, centerX, centerZ, invalidate]);

  useEffect(() => {
    let drag: { pointerId: number; lastX: number } | null = null;
    const handleDown = (event: PointerEvent): void => {
      if (drag || !event.isPrimary || event.button !== 0) return;
      drag = { pointerId: event.pointerId, lastX: event.clientX };
      element.setPointerCapture(event.pointerId);
    };
    const handleMove = (event: PointerEvent): void => {
      if (drag?.pointerId !== event.pointerId) return;
      goal.current = clampAzimuth(goal.current - (event.clientX - drag.lastX) * DRAG_DEG_PER_PX, baseDeg);
      // 손가락을 따라가는 조작은 감쇠 없이 바로 반영한다
      current.current = goal.current;
      drag.lastX = event.clientX;
      invalidate();
    };
    // 놓기, 취소, 강제 해제 모두 캡처 해제로 끝난다
    const handleEnd = (event: PointerEvent): void => {
      if (drag?.pointerId === event.pointerId) drag = null;
    };
    element.addEventListener("pointerdown", handleDown);
    element.addEventListener("pointermove", handleMove);
    element.addEventListener("lostpointercapture", handleEnd);
    return () => {
      element.removeEventListener("pointerdown", handleDown);
      element.removeEventListener("pointermove", handleMove);
      element.removeEventListener("lostpointercapture", handleEnd);
    };
  }, [element, baseDeg, invalidate]);

  useFrame(({ camera }, delta) => {
    if (!(camera instanceof OrthographicCamera)) return;
    const next = isMotionReduced
      ? goal.current
      : MathUtils.damp(current.current, goal.current, ROTATE_DAMPING, Math.min(delta, MAX_FRAME_DELTA_S));
    const isRotated = Math.abs(next - goal.current) < SETTLE_EPSILON_DEG;
    current.current = isRotated ? goal.current : next;

    const { current: shown } = view;
    const isFramed = !isApproaching.current || isMotionReduced
      || (Math.abs(shown.zoom / zoom - 1) < SETTLE_EPSILON_ZOOM && Math.hypot(shown.x - centerX, shown.z - centerZ) < SETTLE_EPSILON_M);
    if (isFramed) isApproaching.current = false;
    const step = Math.min(delta, MAX_FRAME_DELTA_S);
    shown.x = isFramed ? centerX : MathUtils.damp(shown.x, centerX, ROTATE_DAMPING, step);
    shown.z = isFramed ? centerZ : MathUtils.damp(shown.z, centerZ, ROTATE_DAMPING, step);
    shown.zoom = isFramed ? zoom : MathUtils.damp(shown.zoom, zoom, ROTATE_DAMPING, step);

    const azimuth = degToRad(current.current);
    const flat = Math.cos(ELEVATION_RAD) * CAMERA_DISTANCE;
    camera.position.set(
      shown.x + Math.sin(azimuth) * flat,
      height / 2 + Math.sin(ELEVATION_RAD) * CAMERA_DISTANCE,
      shown.z + Math.cos(azimuth) * flat,
    );
    camera.lookAt(shown.x, height / 2, shown.z);
    camera.zoom = shown.zoom;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    if (!isRotated || !isFramed) invalidate();
  });

  return null;
}

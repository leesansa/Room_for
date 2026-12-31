import { useFrame, useThree } from "@react-three/fiber";
import { type RefObject, useEffect, useImperativeHandle, useRef } from "react";
import { MathUtils, OrthographicCamera } from "three";
import { getViewSide } from "@/domain/floorplan/view-side";
import { getFloorplanBounds } from "@/domain/floorplan/wall-shape";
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
const MAX_FRAME_DELTA_S = 1 / 30;
const FRAME_PADDING = 0.9;

export type CameraHandle = { rotateBy: (deltaDeg: number) => void };
type DollhouseCameraProps = { floorplan: Floorplan; isMotionReduced: boolean; handleRef: RefObject<CameraHandle | null> };

const clampAzimuth = (deg: number, baseDeg: number): number =>
  MathUtils.clamp(deg, baseDeg - AZIMUTH_LIMIT_DEG, baseDeg + AZIMUTH_LIMIT_DEG);

export function DollhouseCamera({ floorplan, isMotionReduced, handleRef }: DollhouseCameraProps) {
  const invalidate = useThree((state) => state.invalidate);
  const element = useThree((state) => state.gl.domElement);
  const size = useThree((state) => state.size);
  const baseDeg = DEFAULT_AZIMUTH_DEG * getViewSide(floorplan);
  const current = useRef(baseDeg);
  const goal = useRef(baseDeg);

  const { min, max } = getFloorplanBounds(floorplan);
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
    const isSettled = Math.abs(next - goal.current) < SETTLE_EPSILON_DEG;
    current.current = isSettled ? goal.current : next;

    const azimuth = degToRad(current.current);
    const flat = Math.cos(ELEVATION_RAD) * CAMERA_DISTANCE;
    camera.position.set(
      centerX + Math.sin(azimuth) * flat,
      height / 2 + Math.sin(ELEVATION_RAD) * CAMERA_DISTANCE,
      centerZ + Math.cos(azimuth) * flat,
    );
    camera.lookAt(centerX, height / 2, centerZ);
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    if (!isSettled) invalidate();
  });

  return null;
}

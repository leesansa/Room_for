import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";

export type StageStatus = "loading" | "ready" | "lost" | "failed";

/** 첫 정상 렌더와 컨텍스트 손실·복원을 알린다 */
export function ContextMonitor({ onStatusChange }: { onStatusChange: (status: StageStatus) => void }) {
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

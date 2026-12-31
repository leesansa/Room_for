import dynamic from "next/dynamic";
import { Component, type ReactNode, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Clearance } from "@/domain/placement/clearance";
import type { ResolvedItem } from "@/domain/placement/resolve-items";
import type { Floorplan } from "@/domain/schema/floorplan";
import type { RoomVariant } from "@/domain/schema/room-bundle";
import { RotateLeftIcon, RotateRightIcon } from "@/ui/icons";
import type { StageHandle, StageStatus } from "../viewer-canvas";
import { FloorplanSvg } from "./floorplan-svg";

const ViewerCanvas = dynamic(() => import("../viewer-canvas").then((module) => module.ViewerCanvas), { ssr: false });

const ROTATE_STEP_DEG = 17.5;
/** 잠정값. 이 시간 안에 복구되지 않으면 2D 도면으로 바꾼다 */
const RECOVERY_TIMEOUT_MS = 5000;
/** 잠정값. 느린 회선에서 3D 코드를 내려받는 시간까지 포함한다 */
const LOADING_TIMEOUT_MS = 20_000;

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
const subscribeMotion = (onChange: () => void): (() => void) => {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};

function hasWebGl2(): boolean {
  const context = document.createElement("canvas").getContext("webgl2");
  // 브라우저의 컨텍스트 개수 제한을 차지하지 않도록 바로 놓아준다
  context?.getExtension("WEBGL_lose_context")?.loseContext();
  return context !== null;
}

type RoomStageProps = {
  floorplan: Floorplan;
  variant: RoomVariant;
  items: readonly ResolvedItem[];
  clearances: readonly Clearance[];
  planLabel: string;
  selectedItemId: string | null;
  onSelectItem: (itemId: string | null) => void;
};

export function RoomStage({ floorplan, variant, items, clearances, planLabel, selectedItemId, onSelectItem }: RoomStageProps) {
  const [status, setStatus] = useState<StageStatus>("loading");
  const [attempt, setAttempt] = useState(0);
  const stageRef = useRef<StageHandle>(null);
  const isMotionReduced = useSyncExternalStore(subscribeMotion, () => window.matchMedia(REDUCED_MOTION).matches, () => false);
  // 서버와 첫 렌더에서는 모르는 값이므로 null로 둔다
  const isSupported = useSyncExternalStore(subscribeNothing, getWebGlSupport, () => null);
  const handleFailure = useCallback(() => setStatus("failed"), []);

  useEffect(() => {
    if (status !== "lost" && status !== "loading") return;
    const timer = setTimeout(handleFailure, status === "lost" ? RECOVERY_TIMEOUT_MS : LOADING_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [status, attempt, handleFailure]);

  const handleRetry = (): void => {
    webGlSupport = null;
    setStatus("loading");
    setAttempt((count) => count + 1);
  };

  if (isSupported === false || status === "failed") {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center" data-stage="failed">
        <FloorplanSvg floorplan={floorplan} items={items} clearances={clearances} selectedItemId={selectedItemId} label={planLabel} className="min-h-0 w-full max-w-2xl flex-1" />
        <p className="font-bold">이 기기에서 3D 화면을 열지 못해 도면으로 보여 드려요.</p>
        <button type="button" onClick={handleRetry} className="min-h-11 rounded-lg bg-accent px-5 font-bold text-surface">3D 다시 열기</button>
      </div>
    );
  }

  return (
    <div className="absolute inset-0" data-stage={status}>
      {isSupported && (
        <StageErrorBoundary key={attempt} onError={handleFailure}>
          <ViewerCanvas
            floorplan={floorplan}
            variant={variant}
            items={items}
            clearances={clearances}
            selectedItemId={selectedItemId}
            onSelectItem={onSelectItem}
            isMotionReduced={isMotionReduced}
            onStatusChange={setStatus}
            stageRef={stageRef}
          />
        </StageErrorBoundary>
      )}
      {status !== "ready" && (
        <p className="absolute inset-0 flex items-center justify-center font-bold" role="status">
          {status === "lost" ? "3D 화면을 복구하고 있어요" : "3D 방을 준비하고 있어요"}
        </p>
      )}
      <ul className="sr-only" aria-label="3D 화면에 표시한 가구">
        {variant.layout.labels.map(({ itemId, text }) => <li key={itemId}>{text}</li>)}
      </ul>
      <div className="pointer-events-none absolute inset-x-3 bottom-3 flex justify-end gap-2 lg:inset-x-5 lg:bottom-5">
        <RotateButton label="방을 왼쪽으로 돌리기" onClick={() => stageRef.current?.rotateBy(ROTATE_STEP_DEG)}><RotateLeftIcon /></RotateButton>
        <RotateButton label="방을 오른쪽으로 돌리기" onClick={() => stageRef.current?.rotateBy(-ROTATE_STEP_DEG)}><RotateRightIcon /></RotateButton>
      </div>
    </div>
  );
}

const subscribeNothing = (): (() => void) => () => undefined;
let webGlSupport: boolean | null = null;
/** useSyncExternalStore가 렌더마다 부르므로 컨텍스트 생성은 한 번만 한다 */
function getWebGlSupport(): boolean {
  webGlSupport ??= hasWebGl2();
  return webGlSupport;
}

function RotateButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className="pointer-events-auto flex size-11 items-center justify-center rounded-lg border-2 border-accent bg-surface transition-colors hover:bg-surface-muted">
      {children}
    </button>
  );
}

class StageErrorBoundary extends Component<{ onError: () => void; children: ReactNode }, { hasError: boolean }> {
  override state = { hasError: false };
  static getDerivedStateFromError(): { hasError: boolean } { return { hasError: true }; }
  override componentDidCatch(): void { this.props.onError(); }
  override render(): ReactNode { return this.state.hasError ? null : this.props.children; }
}

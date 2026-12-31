import { useLoader } from "@react-three/fiber";
import { Component, type ReactNode, Suspense, useEffect, useMemo } from "react";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { furnitureMaterial } from "../materials/shared-materials";
import { buildModelGeometry } from "./build-parts-geometry";

const MAX_RETRIES = 2;
const RETRY_DELAY_MS = 3000;

type ModelMeshProps = { src: string; accentColor: string; fallback: ReactNode };

/** 받는 동안과 실패했을 때는 fallback을 그린다 */
export function ModelMesh({ src, accentColor, fallback }: ModelMeshProps) {
  return (
    <ModelBoundary src={src} fallback={fallback}>
      <Suspense fallback={fallback}>
        <LoadedModel src={src} accentColor={accentColor} />
      </Suspense>
    </ModelBoundary>
  );
}

function LoadedModel({ src, accentColor }: Omit<ModelMeshProps, "fallback">) {
  const { scene } = useLoader(GLTFLoader, src);
  const geometry = useMemo(() => buildModelGeometry(scene, accentColor), [scene, accentColor]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} material={furnitureMaterial} castShadow receiveShadow dispose={null} />;
}

type ModelBoundaryProps = { src: string; fallback: ReactNode; children: ReactNode };

/** 모델 하나의 실패가 방 전체로 번지지 않게 막고 몇 번 다시 받아 본다 */
class ModelBoundary extends Component<ModelBoundaryProps, { hasFailed: boolean }> {
  override state = { hasFailed: false };
  private retries = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  static getDerivedStateFromError(): { hasFailed: boolean } {
    return { hasFailed: true };
  }

  override componentDidCatch(): void {
    // 실패한 결과도 캐시에 남으므로 지워야 다시 받는다
    useLoader.clear(GLTFLoader, this.props.src);
    if (this.retries >= MAX_RETRIES) return;
    this.retries += 1;
    this.timer = setTimeout(() => this.setState({ hasFailed: false }), RETRY_DELAY_MS);
  }

  override componentWillUnmount(): void {
    clearTimeout(this.timer);
  }

  override render(): ReactNode {
    return this.state.hasFailed ? this.props.fallback : this.props.children;
  }
}

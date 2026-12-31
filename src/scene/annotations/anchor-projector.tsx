import { useFrame, useThree } from "@react-three/fiber";
import { useEffect } from "react";
import { Vector3 } from "three";

export type Anchor = { id: string; at: readonly [number, number, number] };
export type ProjectHandler = (id: string, xPx: number, yPx: number) => void;

const projected = new Vector3();

/** 3D 지점의 화면 좌표를 프레임마다 알려 준다. 카메라 컴포넌트보다 뒤에 마운트해야 한 프레임 늦지 않는다 */
export function AnchorProjector({ anchors, onProject }: { anchors: readonly Anchor[]; onProject: ProjectHandler }) {
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => invalidate(), [anchors, onProject, invalidate]);

  useFrame(({ camera, size }) => {
    for (const { id, at } of anchors) {
      projected.set(at[0], at[1], at[2]).project(camera);
      onProject(id, ((projected.x + 1) / 2) * size.width, ((1 - projected.y) / 2) * size.height);
    }
  });
  return null;
}

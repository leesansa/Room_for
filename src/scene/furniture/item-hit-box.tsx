import { type ThreeEvent, useThree } from "@react-three/fiber";
import { useCallback, useEffect } from "react";
import { BoxGeometry, EdgesGeometry } from "three";
import type { FurnitureAsset } from "@/domain/schema/asset";
import { selectionMaterial } from "../materials/shared-materials";

// 모듈이 소유하는 공유 지오메트리. dispose하지 않는다
const unitBox = new BoxGeometry();
const unitEdges = new EdgesGeometry(unitBox);

/** 이보다 많이 움직였으면 누른 것이 아니라 방을 돌린 것이다 */
const TAP_LIMIT_PX = 5;
export const isTap = (event: ThreeEvent<MouseEvent>): boolean => event.delta <= TAP_LIMIT_PX;

type ItemHitBoxProps = { dimensions: FurnitureAsset["dimensions"]; isSelected: boolean; onSelect: () => void };

/** 모델의 삼각형 대신 바깥 치수 상자로 누름을 판정하고, 선택되면 그 상자의 모서리를 그린다 */
export function ItemHitBox({ dimensions: { w, d, h }, isSelected, onSelect }: ItemHitBoxProps) {
  const getState = useThree((state) => state.get);
  const setCursor = useCallback((cursor: string) => { getState().gl.domElement.style.cursor = cursor; }, [getState]);
  // 가리킨 채로 프리셋이 바뀌어 사라져도 커서가 남지 않게 한다
  useEffect(() => () => setCursor(""), [setCursor]);

  return (
    <group position-y={h / 2} scale={[w, h, d]}>
      <mesh
        // 그리지는 않지만 three의 Raycaster는 visible을 보지 않으므로 누를 수 있다
        visible={false}
        geometry={unitBox}
        dispose={null}
        onClick={(event) => {
          event.stopPropagation();
          if (isTap(event)) onSelect();
        }}
        // 겹친 상자에서 하나만 벗어나도 out이 오므로 움직일 때마다 다시 정한다
        onPointerMove={() => setCursor("pointer")}
        onPointerOut={() => setCursor("")}
      />
      {isSelected && (
        <lineSegments geometry={unitEdges} material={selectionMaterial} renderOrder={1} raycast={() => null} dispose={null} />
      )}
    </group>
  );
}

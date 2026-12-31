import { useFrame, useThree } from "@react-three/fiber";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { type Group, MathUtils } from "three";
import type { ResolvedItem } from "@/domain/placement/resolve-items";
import { degToRad } from "@/domain/placement/rotation";
import { ItemHitBox } from "./item-hit-box";
import { ModelMesh } from "./model-mesh";
import { buildFurnitureParts } from "./parts";
import { PartsMesh } from "./parts-mesh";
import { type FurnitureScene, getItemKey, switchItems } from "./transition";

const MOVE_DAMPING = 9;
const ENTER_DAMPING = 14;
const LEAVE_DAMPING = 22;
/** 미터와 배율에 함께 쓴다. 화면에서 1px보다 작다 */
const SETTLE_EPSILON = 0.004;
const MAX_FRAME_DELTA_S = 1 / 30;

type FurnitureLayerProps = {
  items: readonly ResolvedItem[];
  hiddenWallIds: readonly string[];
  accentColor: string;
  isMotionReduced: boolean;
  selectedItemId: string | null;
  onSelectItem: (itemId: string) => void;
};

export function FurnitureLayer({ items, hiddenWallIds, accentColor, isMotionReduced, selectedItemId, onSelectItem }: FurnitureLayerProps) {
  const [scene, setScene] = useState<FurnitureScene>({ items, leaving: [], isFirst: true });
  if (scene.items !== items) setScene(switchItems(scene, items));

  const isOnVisibleWall = ({ wallId }: ResolvedItem): boolean => !wallId || !hiddenWallIds.includes(wallId);
  const leaving = scene.leaving.filter(isOnVisibleWall);
  const shared = { accentColor, isMotionReduced, startsHidden: !scene.isFirst };
  // 한 배열로 그려야 사라지던 가구가 돌아올 때 같은 컴포넌트가 이어서 움직인다
  return [
    ...scene.items.filter(isOnVisibleWall).map((item) => (
      // 두 배치를 동시에 그리지 않도록 새 가구는 이전 가구가 모두 사라진 뒤 나타난다
      <FurnitureItem key={getItemKey(item)} item={item} phase={leaving.length > 0 ? "waiting" : "shown"} {...shared}>
        <ItemHitBox dimensions={item.asset.dimensions} isSelected={item.id === selectedItemId} onSelect={() => onSelectItem(item.id)} />
      </FurnitureItem>
    )),
    ...leaving.map((item) => (
      <FurnitureItem
        key={getItemKey(item)}
        item={item}
        phase="leaving"
        onLeft={() => setScene((current) => ({ ...current, leaving: current.leaving.filter((other) => other !== item) }))}
        {...shared}
      />
    )),
  ];
}

type FurnitureItemProps = {
  item: ResolvedItem;
  phase: "shown" | "waiting" | "leaving";
  accentColor: string;
  isMotionReduced: boolean;
  startsHidden: boolean;
  onLeft?: () => void;
  children?: ReactNode;
};

function FurnitureItem({ item, phase, accentColor, isMotionReduced, startsHidden, onLeft, children }: FurnitureItemProps) {
  const parts = useMemo(() => buildFurnitureParts(item.asset), [item.asset]);
  const shape = <PartsMesh parts={parts} accentColor={accentColor} />;
  const { model } = item.asset;

  const invalidate = useThree((state) => state.invalidate);
  const group = useRef<Group>(null);
  const pose = useRef({ x: item.at[0], y: item.elevation, z: item.at[1], deg: item.rotationDeg, scale: startsHidden ? 0 : 1 });
  const hasLeft = useRef(false);

  useEffect(() => {
    hasLeft.current = false;
    invalidate();
  }, [item, phase, isMotionReduced, invalidate]);

  useFrame((_, delta) => {
    if (!group.current) return;
    const now = pose.current;
    const step = Math.min(delta, MAX_FRAME_DELTA_S);
    let isSettled = true;
    const approach = (from: number, to: number, damping: number, epsilon = SETTLE_EPSILON): number => {
      const next = isMotionReduced ? to : MathUtils.damp(from, to, damping, step);
      if (Math.abs(next - to) < epsilon) return to;
      isSettled = false;
      return next;
    };

    now.x = approach(now.x, item.at[0], MOVE_DAMPING);
    now.y = approach(now.y, item.elevation, MOVE_DAMPING);
    now.z = approach(now.z, item.at[1], MOVE_DAMPING);
    // shortcut: 각도 차이가 180°를 넘으면 먼 쪽으로 돈다. 프리셋 사이에 그렇게 도는 가구가 생기면 최단 방향을 고른다
    now.deg = approach(now.deg, item.rotationDeg, MOVE_DAMPING, 0.2);
    // 이미 보이는 가구는 기다리지 않고 자리만 옮긴다
    if (phase === "leaving") now.scale = approach(now.scale, 0, LEAVE_DAMPING, 0.03);
    else if (phase === "shown" || now.scale > 0) now.scale = approach(now.scale, 1, ENTER_DAMPING);

    // 가구 위 소품은 받치는 가구와 함께 낮아져야 공중에 떠 보이지 않는다
    group.current.position.set(now.x, item.wallId ? now.y : now.y * now.scale, now.z);
    group.current.rotation.y = degToRad(now.deg);
    group.current.visible = now.scale > 0;
    group.current.scale.setScalar(now.scale || 1);

    if (phase === "leaving" && now.scale === 0) {
      if (!hasLeft.current) onLeft?.();
      hasLeft.current = true;
    } else if (!isSettled) invalidate();
  });

  return (
    <group ref={group}>
      {model ? <ModelMesh src={model.src} accentColor={accentColor} fallback={shape} /> : shape}
      {children}
    </group>
  );
}

import { type ReactNode, useMemo } from "react";
import type { ResolvedItem } from "@/domain/placement/resolve-items";
import { degToRad } from "@/domain/placement/rotation";
import { ItemHitBox } from "./item-hit-box";
import { ModelMesh } from "./model-mesh";
import { buildFurnitureParts } from "./parts";
import { PartsMesh } from "./parts-mesh";

type FurnitureLayerProps = {
  items: readonly ResolvedItem[];
  hiddenWallIds: readonly string[];
  accentColor: string;
  selectedItemId: string | null;
  onSelectItem: (itemId: string) => void;
};

export function FurnitureLayer({ items, hiddenWallIds, accentColor, selectedItemId, onSelectItem }: FurnitureLayerProps) {
  return items
    .filter(({ wallId }) => !wallId || !hiddenWallIds.includes(wallId))
    .map((item) => (
      <FurnitureItem key={`${item.id}:${item.asset.id}`} item={item} accentColor={accentColor}>
        <ItemHitBox dimensions={item.asset.dimensions} isSelected={item.id === selectedItemId} onSelect={() => onSelectItem(item.id)} />
      </FurnitureItem>
    ));
}

function FurnitureItem({ item, accentColor, children }: { item: ResolvedItem; accentColor: string; children: ReactNode }) {
  const parts = useMemo(() => buildFurnitureParts(item.asset), [item.asset]);
  const shape = <PartsMesh parts={parts} accentColor={accentColor} />;
  const { model } = item.asset;
  return (
    <group position={[item.at[0], item.elevation, item.at[1]]} rotation-y={degToRad(item.rotationDeg)}>
      {model ? <ModelMesh src={model.src} accentColor={accentColor} fallback={shape} /> : shape}
      {children}
    </group>
  );
}

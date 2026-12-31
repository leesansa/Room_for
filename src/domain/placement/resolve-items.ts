import { getWallFrame, wallPoint } from "../floorplan/wall-shape";
import type { FurnitureAsset } from "../schema/asset";
import type { Vec2 } from "../schema/common";
import type { Floorplan } from "../schema/floorplan";
import type { PlacedItem } from "../schema/placed-item";
import { rotateVec2 } from "./rotation";

export type ResolvedItem = {
  id: string;
  asset: FurnitureAsset;
  /** 바닥 중앙 원점의 월드 위치. [x, z], 미터 */
  at: Vec2;
  /** 바닥에서 아랫면까지의 높이 */
  elevation: number;
  rotationDeg: number;
  /** 벽걸이면 붙은 벽. 벽이 숨으면 함께 숨는다 */
  wallId?: string;
};

type AssetMap = Readonly<Record<string, FurnitureAsset>>;

/** 바닥·벽·가구 위 배치를 모두 월드 좌표로 바꾼다. 결과 순서는 입력 순서를 따른다 */
export function resolveItems(floorplan: Floorplan, items: readonly PlacedItem[], assets: AssetMap): ResolvedItem[] {
  const resolve = (item: PlacedItem): ResolvedItem => {
    const asset = assets[item.assetId];
    if (!asset) throw new Error(`없는 에셋입니다: ${item.assetId}`);
    const { mount, rotationDeg, id } = item;

    switch (mount.type) {
      case "floor":
        return { id, asset, at: mount.at, elevation: 0, rotationDeg };
      case "wall": {
        const wall = floorplan.walls.find((candidate) => candidate.id === mount.wallId);
        if (!wall) throw new Error(`없는 벽입니다: ${mount.wallId}`);
        const frame = getWallFrame(floorplan, wall);
        const sign = mount.side === "left" ? 1 : -1;
        const at = wallPoint(frame, mount.offset, sign * (wall.thickness / 2 + asset.dimensions.d / 2));
        const facingDeg = (Math.atan2(frame.left[0] * sign, frame.left[1] * sign) * 180) / Math.PI;
        return { id, asset, at, elevation: mount.height, rotationDeg: facingDeg + rotationDeg, wallId: wall.id };
      }
      case "surface": {
        const parentItem = items.find((candidate) => candidate.id === mount.itemId);
        // 한 단계만 허용하므로 순환 참조가 생길 수 없다
        if (parentItem?.mount.type !== "floor") throw new Error(`바닥 가구 위에만 올릴 수 있습니다: ${id}`);
        const parent = resolve(parentItem);
        const [dx, dz] = rotateVec2(mount.at, parent.rotationDeg);
        return {
          id, asset,
          at: [parent.at[0] + dx, parent.at[1] + dz],
          elevation: parent.asset.dimensions.h,
          rotationDeg: parent.rotationDeg + rotationDeg,
        };
      }
      default: {
        const unreachable: never = mount;
        throw new Error(`알 수 없는 mount: ${JSON.stringify(unreachable)}`);
      }
    }
  };
  return items.map(resolve);
}

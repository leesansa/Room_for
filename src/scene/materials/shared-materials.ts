import { CanvasTexture, LineBasicMaterial, MeshBasicMaterial, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace } from "three";
import type { FloorMaterial } from "@/domain/schema/floorplan";
import { HOME_WALL_COLOR, PART_COLORS, SELECTION_COLOR, SLAB_COLOR, WALL_TOP_COLOR } from "./colors";

// 모듈이 소유하는 공유 머티리얼. 생성 후 바꾸거나 dispose하지 않는다
export const furnitureMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 0.82 });
export const glowMaterial = new MeshBasicMaterial({ color: PART_COLORS.glow });
export const wallTopMaterial = new MeshStandardMaterial({ color: WALL_TOP_COLOR, roughness: 1 });
export const homeWallMaterial = new MeshStandardMaterial({ color: HOME_WALL_COLOR, roughness: 1 });
export const slabMaterial = new MeshStandardMaterial({ color: SLAB_COLOR, roughness: 1 });
/** 다른 가구에 가려져도 선택한 자리가 보인다 */
export const selectionMaterial = new LineBasicMaterial({ color: SELECTION_COLOR, depthTest: false });
/** 화면에는 그리지 않고 그림자만 드리운다. 천장이 없으면 햇빛이 방 전체를 덮는다 */
export const shadowOnlyMaterial = new MeshBasicMaterial({ colorWrite: false, depthWrite: false });

const TEXTURE_SIZE_PX = 512;

type FloorStyle = { colors: readonly [string, ...string[]]; seam: string; columns: number; rows: number; tileSize: number };
const FLOOR_STYLES: Record<FloorMaterial, FloorStyle> = {
  oak: { colors: ["#cf9a66", "#c99360", "#d5a26e", "#c68e5b"], seam: "#b07a4b", columns: 2, rows: 12, tileSize: 1.8 },
  walnut: { colors: ["#99663f", "#8f5d38", "#a06d45", "#885733"], seam: "#6f4527", columns: 2, rows: 12, tileSize: 1.8 },
  tile: { colors: ["#ece4d8", "#e8dfd2"], seam: "#d3c7b8", columns: 4, rows: 4, tileSize: 0.8 },
};

function createFloorMaterial({ colors, seam, columns, rows, tileSize }: FloorStyle): MeshStandardMaterial {
  const canvas = document.createElement("canvas");
  canvas.width = TEXTURE_SIZE_PX;
  canvas.height = TEXTURE_SIZE_PX;
  const context = canvas.getContext("2d");
  if (context) {
    const w = TEXTURE_SIZE_PX / columns;
    const h = TEXTURE_SIZE_PX / rows;
    context.fillStyle = seam;
    context.fillRect(0, 0, TEXTURE_SIZE_PX, TEXTURE_SIZE_PX);
    for (let row = 0; row < rows; row += 1) {
      // 마루는 줄마다 이음매를 어긋나게 놓는다
      const shift = rows > columns ? (row % 3) * (w / 3) : 0;
      for (let column = -1; column < columns; column += 1) {
        context.fillStyle = colors[(row * 5 + ((column + columns) % columns) * 3) % colors.length] ?? colors[0];
        context.fillRect(column * w + shift + 1, row * h + 1, w - 2, h - 2);
      }
    }
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.wrapS = RepeatWrapping;
  map.wrapT = RepeatWrapping;
  map.anisotropy = 4;
  // 바닥 UV가 미터 단위이므로 타일 크기의 역수로 반복한다
  map.repeat.set(1 / tileSize, 1 / tileSize);
  return new MeshStandardMaterial({ map, roughness: 0.85 });
}

const floorMaterials = new Map<FloorMaterial, MeshStandardMaterial>();
export function getFloorMaterial(kind: FloorMaterial): MeshStandardMaterial {
  const cached = floorMaterials.get(kind);
  if (cached) return cached;
  const material = createFloorMaterial(FLOOR_STYLES[kind]);
  floorMaterials.set(kind, material);
  return material;
}

import { BoxGeometry, BufferAttribute, type BufferGeometry, Color, CylinderGeometry, type Material, Mesh, type Object3D, SphereGeometry } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { degToRad } from "@/domain/placement/rotation";
import { PART_COLORS } from "../materials/colors";
import type { Part, PartColor } from "./parts";

/** 이보다 얇은 상자는 모서리를 둥글려도 보이지 않으므로 삼각형을 아낀다 */
const MIN_ROUNDED_SIZE = 0.05;
const MAX_CORNER_RADIUS = 0.03;
const RADIAL_SEGMENTS = 20;

function createPrimitive({ kind, size: [w, h, d] }: Part): BufferGeometry {
  switch (kind) {
    case "box": {
      const smallest = Math.min(w, h, d);
      return smallest < MIN_ROUNDED_SIZE
        ? new BoxGeometry(w, h, d)
        : new RoundedBoxGeometry(w, h, d, 2, Math.min(MAX_CORNER_RADIUS, smallest / 3));
    }
    case "cylinder":
      return new CylinderGeometry(0.5, 0.5, 1, RADIAL_SEGMENTS).scale(w, h, d);
    case "ellipsoid":
      return new SphereGeometry(0.5, RADIAL_SEGMENTS, 12).scale(w, h, d);
    default: {
      const unreachable: never = kind;
      throw new Error(`알 수 없는 도형: ${String(unreachable)}`);
    }
  }
}

const color = new Color();
const paint = (geometry: BufferGeometry, name: PartColor, accentColor: string): void => {
  color.set(name === "accent" ? accentColor : PART_COLORS[name]);
  const { count } = geometry.getAttribute("position");
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) color.toArray(colors, i * 3);
  geometry.setAttribute("color", new BufferAttribute(colors, 3));
};

const isPartColor = (name: string): name is PartColor => name === "accent" || name in PART_COLORS;

/** GLB의 재질 이름을 색으로 바꿔 도형 가구와 같은 머티리얼 하나로 그린다. 원본은 캐시가 소유하므로 복제한다 */
export function buildModelGeometry(scene: Object3D, accentColor: string): BufferGeometry {
  const pieces: BufferGeometry[] = [];
  scene.updateMatrixWorld(true);
  scene.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const { geometry, material, matrixWorld } = object as Mesh<BufferGeometry, Material>;
    if (!isPartColor(material.name)) throw new Error(`알 수 없는 색 이름: ${material.name}`);
    const piece = geometry.clone().applyMatrix4(matrixWorld);
    paint(piece, material.name, accentColor);
    pieces.push(piece);
  });
  if (pieces.length === 0) throw new Error("모델에 메시가 없습니다");
  return mergeGeometries(pieces);
}

/** 부품을 정점 색상이 있는 하나의 형상으로 합친다. 가구 하나가 드로우콜 하나가 된다 */
export function buildPartsGeometry(parts: readonly Part[], accentColor: string): BufferGeometry | null {
  if (parts.length === 0) return null;
  const pieces = parts.map((part) => {
    const primitive = createPrimitive(part);
    const piece = primitive.index ? primitive.toNonIndexed() : primitive;
    if (part.tiltDeg) piece.rotateX(degToRad(part.tiltDeg));
    piece.translate(part.at[0], part.at[1] + part.size[1] / 2, part.at[2]);
    piece.deleteAttribute("uv");
    paint(piece, part.color, accentColor);
    return piece;
  });
  return mergeGeometries(pieces);
}

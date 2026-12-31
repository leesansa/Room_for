import type { FurnitureAsset, FurnitureShape } from "@/domain/schema/asset";

export type PartColor =
  | "wood" | "woodDark" | "white" | "cream" | "paper" | "steel" | "dark" | "screen"
  | "leaf" | "leafDark" | "pot" | "rattan" | "fur" | "glow" | "accent";

/** 가구를 이루는 기본 도형. 3D 형상과 2D 도면 기호가 이 목록을 함께 쓴다 */
export type Part = {
  kind: "box" | "cylinder" | "ellipsoid";
  /** 폭, 높이, 깊이 */
  size: readonly [number, number, number];
  /** 도형 아랫면 중앙. 가구 원점(바닥 중앙) 기준, 정면 +Z */
  at: readonly [number, number, number];
  color: PartColor;
  /** X축 기울기 */
  tiltDeg?: number;
};

type Size = FurnitureAsset["dimensions"];
type Triple = readonly [number, number, number];

const box = (size: Triple, at: Triple, color: PartColor, tiltDeg?: number): Part => ({ kind: "box", size, at, color, tiltDeg });
const cylinder = (size: Triple, at: Triple, color: PartColor): Part => ({ kind: "cylinder", size, at, color });
const ball = (size: Triple, at: Triple, color: PartColor): Part => ({ kind: "ellipsoid", size, at, color });

const legs = (w: number, d: number, h: number, thickness: number, color: PartColor): Part[] =>
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx = 1, sz = 1]) =>
    box([thickness, h, thickness], [sx * (w / 2 - thickness), 0, sz * (d / 2 - thickness)], color));

/** 책등을 나란히 꽂는다. 남색(강조색) 책을 섞어 UI와 방을 잇는다 */
const bookRow = (count: number, from: Triple, depth: number, height: number): Part[] =>
  Array.from({ length: count }, (_, i) => box(
    [0.035, height * (i % 3 === 1 ? 0.86 : 1), depth],
    [from[0] + i * 0.038, from[1], from[2]],
    i % 4 === 1 ? "accent" : i % 4 === 3 ? "cream" : "paper",
  ));

const LEAVES: readonly Triple[] = [[0, 1, 0], [-0.55, 0.72, 0.3], [0.55, 0.66, 0.25], [0.2, 0.52, -0.55], [-0.35, 0.42, -0.45], [0.05, 0.34, 0.6]];

const BUILDERS: Record<FurnitureShape, (size: Size) => Part[]> = {
  desk: ({ w, d, h }) => [
    box([w, 0.04, d], [0, h - 0.04, 0], "wood"),
    ...legs(w, d, h - 0.04, 0.05, "wood"),
    box([0.42, 0.56, d - 0.1], [-w / 2 + 0.3, 0.08, 0], "wood"),
    ...[0.1, 0.28, 0.46].map((y) => box([0.38, 0.16, 0.02], [-w / 2 + 0.3, y, d / 2 - 0.045], "cream")),
  ],
  monitor: ({ w, d, h }) => [
    box([0.24, 0.015, 0.16], [0, 0, -d / 2 + 0.1], "steel"),
    box([0.05, 0.16, 0.03], [0, 0, -d / 2 + 0.08], "steel"),
    box([w, h - 0.12, 0.03], [0, 0.12, -d / 2 + 0.1], "dark"),
    box([w - 0.04, h - 0.16, 0.01], [0, 0.14, -d / 2 + 0.12], "screen"),
    box([0.42, 0.015, 0.13], [-0.05, 0, d / 2 - 0.1], "white"),
    ball([0.06, 0.03, 0.1], [0.27, 0, d / 2 - 0.1], "white"),
  ],
  chair: ({ w, d, h }) => [
    box([w * 0.9, 0.04, 0.06], [0, 0.04, 0], "dark"),
    box([0.06, 0.04, d * 0.9], [0, 0.04, 0], "dark"),
    cylinder([0.06, 0.38, 0.06], [0, 0.06, 0], "steel"),
    box([w * 0.8, 0.08, d * 0.78], [0, 0.43, 0.03], "dark"),
    box([w * 0.74, h - 0.6, 0.05], [0, 0.58, -d / 2 + 0.08], "dark", -6),
    box([0.05, 0.03, 0.26], [-w / 2 + 0.03, 0.66, 0], "steel"),
    box([0.05, 0.03, 0.26], [w / 2 - 0.03, 0.66, 0], "steel"),
  ],
  bed: ({ w, d, h }) => [
    box([w, h, 0.05], [0, 0, -d / 2 + 0.025], "wood"),
    box([w, 0.24, d - 0.05], [0, 0.04, 0.025], "wood"),
    box([w - 0.04, 0.2, d - 0.1], [0, 0.26, 0.03], "white"),
    box([w - 0.01, 0.12, d * 0.68], [0, 0.39, d * 0.15], "cream"),
    box([w, 0.13, d * 0.24], [0, 0.4, d * 0.2], "accent"),
    ...[-1, 1].map((side) => box([w * 0.42, 0.12, 0.32], [side * w * 0.23, 0.45, -d / 2 + 0.27], "white", 12)),
  ],
  bookcase: ({ w, d, h }) => [
    ...[0, h / 2 - 0.015, h - 0.03].map((y) => box([w, 0.03, d], [0, y, 0], "wood")),
    ...[-w / 2 + 0.015, 0, w / 2 - 0.015].map((x) => box([0.03, h - 0.03, d - 0.01], [x, 0, 0], "wood")),
    box([w, h - 0.03, 0.02], [0, 0, -d / 2 + 0.01], "wood"),
    ...bookRow(9, [-w / 2 + 0.08, h / 2 + 0.015, 0.02], d * 0.7, 0.26),
    ...bookRow(8, [0.08, 0.03, 0.02], d * 0.7, 0.25),
    box([w / 2 - 0.12, 0.2, d * 0.75], [-w / 4, 0.03, 0.02], "rattan"),
    box([w / 2 - 0.18, 0.1, d * 0.7], [w / 4, h / 2 + 0.015, 0.02], "cream"),
  ],
  "wall-shelf": ({ w, d, h }) => [
    ...[0, h / 2].map((y) => box([w, 0.03, d], [0, y, 0], "wood")),
    ...bookRow(7, [-0.05, 0.03, 0], d * 0.75, 0.22),
    box([0.16, 0.12, 0.16], [0.3, h / 2 + 0.03, 0], "cream"),
    cylinder([0.14, 0.12, 0.14], [-w / 2 + 0.14, h / 2 + 0.03, 0], "white"),
    ball([0.24, 0.16, 0.22], [-w / 2 + 0.14, h / 2 + 0.13, 0], "leaf"),
    ball([0.12, 0.26, 0.1], [-w / 2 + 0.06, h / 2 - 0.12, d / 2 - 0.05], "leafDark"),
  ],
  rug: ({ w, d, h }) => [
    box([w, h * 0.6, d], [0, 0, 0], "cream"),
    ...[-1, 1].map((side) => box([w * 0.94, h * 0.7, 0.03], [0, 0, side * (d / 2 - 0.08)], "rattan")),
  ],
  "rug-round": ({ w, d, h }) => [
    cylinder([w, h * 0.6, d], [0, 0, 0], "rattan"),
    cylinder([w - 0.1, h * 0.75, d - 0.1], [0, 0, 0], "cream"),
  ],
  plant: ({ w, d, h }) => {
    const potH = h * 0.28;
    const spread = w * 0.55;
    return [
      cylinder([w * 0.62, potH, d * 0.62], [0, 0, 0], "pot"),
      cylinder([w * 0.08, h * 0.5, d * 0.08], [0, potH, 0], "woodDark"),
      ...LEAVES.map(([x, y, z], i) => ball(
        [spread, h * 0.24, spread],
        [x * w * 0.4, potH + (h * 0.76 - potH) * y, z * d * 0.4],
        i % 2 === 0 ? "leaf" : "leafDark",
      )),
    ];
  },
  "table-lamp": ({ w, h }) => [
    cylinder([w * 0.7, 0.03, w * 0.7], [0, 0, 0], "wood"),
    cylinder([0.03, h * 0.5, 0.03], [0, 0.03, 0], "wood"),
    ball([w, h * 0.55, w], [0, h * 0.45, 0], "glow"),
  ],
  books: ({ w, d, h }) => bookRow(Math.floor(w / 0.038), [-w / 2 + 0.02, 0, 0], d, h),
  "kitchen-counter": ({ w, d, h }) => [
    box([w, h - 0.04, d - 0.03], [0, 0, -0.015], "white"),
    box([w, 0.04, d], [0, h - 0.04, 0], "cream"),
    box([w / 2 - 0.02, h - 0.16, 0.015], [-w / 4, 0.08, d / 2 - 0.025], "cream"),
    box([w / 2 - 0.02, h - 0.16, 0.015], [w / 4, 0.08, d / 2 - 0.025], "cream"),
    box([0.42, 0.012, 0.34], [-w / 4, h - 0.004, 0.02], "steel"),
    box([0.34, 0.013, 0.26], [-w / 4, h, 0.02], "dark"),
    cylinder([0.03, 0.24, 0.03], [-w / 4, h, -d / 2 + 0.07], "steel"),
    box([0.025, 0.025, 0.16], [-w / 4, h + 0.23, -d / 2 + 0.14], "steel"),
    box([0.44, 0.012, 0.34], [w / 4, h, 0], "dark"),
    ...[-1, 1].map((side) => cylinder([0.15, 0.014, 0.15], [w / 4 + side * 0.1, h, 0], "steel")),
  ],
  "kitchen-upper": ({ w, d, h }) => [
    box([w, h, d - 0.02], [0, 0, -0.01], "white"),
    ...[-1, 0, 1].map((i) => box([w / 3 - 0.02, h - 0.03, 0.015], [(i * w) / 3, 0.015, d / 2 - 0.01], "cream")),
    box([w * 0.9, 0.012, 0.04], [0, -0.012, -0.05], "glow"),
  ],
  fridge: ({ w, d, h }) => [
    box([w, h, d - 0.03], [0, 0, -0.015], "white"),
    box([w - 0.02, h * 0.62, 0.02], [0, 0.03, d / 2 - 0.025], "cream"),
    box([w - 0.02, h * 0.32, 0.02], [0, h * 0.65, d / 2 - 0.025], "cream"),
    box([0.02, 0.3, 0.02], [-w / 2 + 0.06, h * 0.32, d / 2 - 0.01], "steel"),
    box([0.02, 0.2, 0.02], [-w / 2 + 0.06, h * 0.68, d / 2 - 0.01], "steel"),
  ],
  toilet: ({ w, d, h }) => [
    box([w, h, 0.18], [0, 0, -d / 2 + 0.09], "white"),
    cylinder([w * 0.7, 0.38, d * 0.55], [0, 0, 0.08], "white"),
    cylinder([w * 0.95, 0.05, d * 0.7], [0, 0.38, 0.08], "cream"),
  ],
  basin: ({ w, d, h }) => [
    box([w * 0.9, h - 0.2, d * 0.85], [0, 0, 0], "wood"),
    box([w, 0.16, d], [0, h - 0.2, 0], "white"),
    cylinder([w * 0.7, 0.012, d * 0.7], [0, h - 0.045, 0.02], "cream"),
    cylinder([0.025, 0.12, 0.025], [0, h - 0.12, -d / 2 + 0.05], "steel"),
  ],
  shower: ({ d, h }) => [
    cylinder([0.025, h, 0.025], [0, 0, -d / 2 + 0.03], "steel"),
    box([0.025, 0.025, d * 0.6], [0, h - 0.04, -0.03], "steel"),
    cylinder([0.18, 0.03, 0.18], [0, h - 0.08, 0.04], "steel"),
  ],
  "shoe-cabinet": ({ w, d, h }) => [
    box([w, h - 0.03, d - 0.02], [0, 0, -0.01], "cream"),
    box([w, 0.03, d], [0, h - 0.03, 0], "wood"),
    ...[-1, 1].map((side) => box([w / 2 - 0.02, h - 0.1, 0.015], [(side * w) / 4, 0.04, d / 2 - 0.015], "white")),
  ],
  "cat-tower": ({ w, d, h }) => [
    box([w, 0.05, d], [0, 0, 0], "wood"),
    cylinder([0.1, h - 0.1, 0.1], [-w / 2 + 0.13, 0.05, -d / 2 + 0.13], "rattan"),
    cylinder([0.1, h * 0.6, 0.1], [w / 2 - 0.13, 0.05, d / 2 - 0.13], "rattan"),
    box([w * 0.62, 0.32, d * 0.62], [-w * 0.12, h * 0.22, -d * 0.12], "cream"),
    cylinder([0.18, 0.18, 0.01], [-w * 0.12, h * 0.26, d * 0.19], "dark"),
    box([w * 0.7, 0.05, d * 0.7], [w * 0.14, h * 0.6, d * 0.14], "accent"),
    cylinder([w * 0.7, 0.09, d * 0.7], [-w * 0.14, h - 0.09, -d * 0.14], "accent"),
  ],
  "cat-hammock": ({ w, d, h }) => [
    box([w, 0.03, 0.03], [0, h - 0.06, d / 2 - 0.02], "wood"),
    box([w, 0.03, 0.03], [0, h - 0.06, -d / 2 + 0.02], "wood"),
    box([w - 0.04, 0.05, d], [0, 0.1, 0], "accent"),
    ball([0.38, 0.14, 0.22], [0.06, 0.14, 0], "fur"),
    ball([0.14, 0.12, 0.14], [-0.16, 0.16, 0.03], "fur"),
  ],
  "cat-step": ({ w, d, h }) => [
    box([w, h * 0.6, d], [0, 0, 0], "wood"),
    box([w - 0.04, h * 0.4, d - 0.04], [0, h * 0.6, 0], "accent"),
  ],
  cat: ({ w, d, h }) => [
    ball([w * 0.9, h * 0.62, d * 0.7], [0, 0, -0.04], "fur"),
    ball([w * 0.72, h * 0.48, w * 0.72], [0, h * 0.44, d / 2 - 0.1], "fur"),
    ...[-1, 1].map((side) => box([0.04, 0.05, 0.02], [side * 0.045, h * 0.86, d / 2 - 0.1], "woodDark")),
    box([0.03, 0.03, 0.16], [0.07, 0.01, -d / 2 + 0.08], "woodDark"),
  ],
  sofa: ({ w, d, h }) => [
    box([w, 0.3, d], [0, 0.08, 0], "cream"),
    box([w, h - 0.1, 0.18], [0, 0.1, -d / 2 + 0.09], "cream"),
    ...[-1, 1].map((side) => box([0.14, 0.46, d], [side * (w / 2 - 0.07), 0.08, 0], "cream")),
    ...[-1, 1].map((side) => box([w / 2 - 0.16, 0.12, d - 0.2], [side * (w / 4 - 0.07), 0.38, 0.08], "paper")),
    box([0.32, 0.3, 0.12], [-w / 4, 0.48, -d / 2 + 0.25], "accent", -14),
  ],
  "coffee-table": ({ w, d, h }) => [
    cylinder([w * 0.5, 0.03, d * 0.5], [0, 0, 0], "wood"),
    cylinder([0.07, h - 0.05, 0.07], [0, 0.02, 0], "wood"),
    cylinder([w, 0.035, d], [0, h - 0.035, 0], "wood"),
  ],
  "low-table": ({ w, d, h }) => [
    box([w, 0.04, d], [0, h - 0.04, 0], "wood"),
    ...legs(w, d, h - 0.04, 0.05, "wood"),
  ],
  tv: ({ w, d, h }) => [
    box([w * 0.5, 0.03, d], [0, 0, 0], "dark"),
    box([w, h - 0.06, 0.05], [0, 0.06, 0], "dark"),
    box([w - 0.06, h - 0.12, 0.01], [0, 0.09, 0.03], "screen"),
  ],
  wardrobe: ({ w, d, h }) => [
    box([w, h, d - 0.03], [0, 0, -0.015], "wood"),
    ...[-1, 1].map((side) => box([w / 2 - 0.02, h - 0.1, 0.02], [(side * w) / 4, 0.06, d / 2 - 0.02], "cream")),
    ...[-1, 1].map((side) => box([0.02, 0.2, 0.02], [side * 0.05, h * 0.45, d / 2 - 0.01], "steel")),
  ],
  "bar-table": ({ w, d, h }) => [
    box([w, 0.05, d], [0, h - 0.05, 0], "wood"),
    ...legs(w, d, h - 0.05, 0.05, "dark"),
    box([w - 0.1, 0.03, 0.03], [0, 0.2, -d / 2 + 0.05], "dark"),
    ...[-0.225, 0.2].map((x) => cylinder([0.08, 0.08, 0.08], [x * w, h, 0.05], "white")),
    cylinder([0.12, 0.2, 0.12], [0.375 * w, h, -0.05], "accent"),
  ],
  stool: ({ w, d, h }) => [
    ...legs(w, d, h - 0.05, 0.035, "dark"),
    box([w - 0.06, 0.025, 0.025], [0, 0.22, d / 2 - 0.035], "dark"),
    cylinder([w, 0.06, d], [0, h - 0.06, 0], "accent"),
  ],
  sideboard: ({ w, d, h }) => [
    box([w, h - 0.16, d - 0.02], [0, 0.12, -0.01], "wood"),
    box([w, 0.04, d], [0, h - 0.04, 0], "woodDark"),
    ...legs(w, d, 0.12, 0.04, "woodDark"),
    ...[-1, 1].map((side) => box([w / 2 - 0.03, h - 0.24, 0.015], [(side * w) / 4, 0.15, d / 2 - 0.015], "cream")),
  ],
  "coffee-machine": ({ w, d, h }) => [
    box([w, h * 0.92, d * 0.55], [0, 0, -d * 0.22], "steel"),
    box([w, h * 0.3, d], [0, h * 0.62, 0], "steel"),
    box([w, 0.05, d], [0, 0, 0], "dark"),
    cylinder([0.06, 0.06, 0.06], [-0.07, 0.05, d * 0.22], "white"),
    cylinder([0.06, 0.06, 0.06], [0.07, 0.05, d * 0.22], "white"),
  ],
  "lounge-chair": ({ w, d, h }) => [
    ...legs(w, d, 0.3, 0.05, "wood"),
    box([w, 0.05, d], [0, 0.26, 0], "wood"),
    box([w - 0.08, 0.14, d - 0.16], [0, 0.31, 0.06], "accent"),
    box([w - 0.08, h - 0.42, 0.12], [0, 0.4, -d / 2 + 0.12], "accent", -10),
  ],
  pouf: ({ w, d, h }) => [
    ...legs(w, d, 0.1, 0.05, "wood"),
    box([w, h - 0.1, d], [0, 0.1, 0], "accent"),
  ],
  "floor-lamp": ({ w, d, h }) => [
    cylinder([w * 0.8, 0.03, d * 0.8], [0, 0, 0], "steel"),
    cylinder([0.03, h - 0.3, 0.03], [0, 0.03, 0], "steel"),
    cylinder([w, 0.3, d], [0, h - 0.3, 0], "glow"),
  ],
  speaker: ({ w, d, h }) => [
    box([w, h, d - 0.02], [0, 0, -0.01], "wood"),
    box([w - 0.03, h - 0.03, 0.02], [0, 0.015, d / 2 - 0.01], "dark"),
  ],
  "trash-can": ({ w, d, h }) => [
    cylinder([w, h - 0.06, d], [0, 0, 0], "steel"),
    cylinder([w, 0.06, d], [0, h - 0.06, 0], "dark"),
  ],
  "cardboard-box": ({ w, d, h }) => [
    box([w, h * 0.8, d], [0, 0, 0], "rattan"),
    box([w - 0.06, 0.01, d - 0.06], [0, h * 0.8, 0], "woodDark"),
  ],
  "coat-rack": ({ w, d, h }) => [
    box([w, 0.05, 0.05], [0, 0, 0], "wood"),
    box([0.05, 0.05, d], [0, 0, 0], "wood"),
    cylinder([0.06, h, 0.06], [0, 0, 0], "wood"),
    ...[h - 0.12, h - 0.35].flatMap((y) => [
      box([w * 0.7, 0.03, 0.03], [0, y, 0], "wood"),
      box([0.03, 0.03, d * 0.7], [0, y, 0], "wood"),
    ]),
  ],
  radio: ({ w, d, h }) => [
    box([w, h * 0.8, d - 0.01], [0, 0, 0], "wood"),
    box([w - 0.04, h * 0.6, 0.01], [0, h * 0.1, d / 2 - 0.005], "dark"),
    box([w * 0.8, 0.02, 0.02], [0, h - 0.02, 0], "dark"),
  ],
  blender: ({ w, d, h }) => [
    cylinder([w, h * 0.35, d], [0, 0, 0], "dark"),
    cylinder([w * 0.8, h * 0.55, d * 0.8], [0, h * 0.35, 0], "screen"),
    cylinder([w * 0.8, h * 0.1, d * 0.8], [0, h * 0.9, 0], "dark"),
  ],
  toaster: ({ w, d, h }) => [
    box([w, h - 0.005, d], [0, 0, 0], "steel"),
    ...[-1, 1].map((side) => box([w * 0.7, 0.01, 0.03], [0, h - 0.01, side * d * 0.18], "dark")),
  ],
};

export function buildFurnitureParts({ shape, dimensions }: FurnitureAsset): Part[] {
  return BUILDERS[shape](dimensions);
}

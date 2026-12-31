import type { Opening, Wall } from "@/domain/schema/floorplan";
import type { Part } from "../furniture/parts";

const FRAME = 0.06;
const CURTAIN_FOLDS = 5;
const CURTAIN_FOLD_WIDTH = 0.07;

/** 창틀, 커튼, 문짝. 원점은 개구부 가운데 바닥, +X는 벽 진행 방향, +Z는 벽 오른쪽 */
export function buildOpeningParts(opening: Opening, wall: Wall): Part[] {
  const { width, height } = opening;
  const depth = wall.thickness + 0.02;
  if (opening.type === "door") {
    return [
      { kind: "box", size: [width - 0.04, height - 0.02, 0.05], at: [0, 0, 0], color: "wood" },
      ...[-1, 1].map((side): Part => ({ kind: "box", size: [0.04, height, depth], at: [side * (width / 2 - 0.02), 0, 0], color: "woodDark" })),
      { kind: "box", size: [width, 0.04, depth], at: [0, height - 0.04, 0], color: "woodDark" },
      { kind: "box", size: [0.12, 0.03, 0.12], at: [opening.hinge === "start" ? width / 2 - 0.14 : -width / 2 + 0.14, 0.95, 0], color: "dark" },
    ];
  }
  if (opening.type === "passage") return [];
  const y = opening.sillHeight;
  const vertical = (x: number, thickness: number): Part =>
    ({ kind: "box", size: [thickness, height, depth * 0.6], at: [x, y, 0], color: "wood" });
  const horizontal = (at: number, thickness: number, d = depth): Part =>
    ({ kind: "box", size: [width, thickness, d], at: [0, at, 0], color: "wood" });
  const curtain = [-1, 1].flatMap((side) => Array.from({ length: CURTAIN_FOLDS }, (_, i): Part => ({
    kind: "cylinder",
    size: [CURTAIN_FOLD_WIDTH, y + height + 0.05, 0.05],
    at: [side * (width / 2 + 0.12 - i * CURTAIN_FOLD_WIDTH * 0.85), 0.03, wall.thickness / 2 + 0.04],
    color: i % 2 === 0 ? "paper" : "white",
  })));
  return [
    vertical(-width / 2 + FRAME / 2, FRAME), vertical(width / 2 - FRAME / 2, FRAME),
    vertical(-width / 6, FRAME * 0.7), vertical(width / 6, FRAME * 0.7),
    horizontal(y, FRAME), horizontal(y + height - FRAME, FRAME), horizontal(y + height * 0.62, FRAME * 0.6, depth * 0.5),
    { kind: "box", size: [width + 0.5, 0.03, 0.03], at: [0, y + height + 0.08, wall.thickness / 2 + 0.04], color: "woodDark" },
    ...curtain,
  ];
}

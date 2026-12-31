import type { Vec2 } from "../schema/common";

type Landmark = "window" | "kitchen" | "door";

/** 묶음 안의 가구. 기준점은 벽에 닿는 뒷면 가운데이고 +Z가 방 안쪽이다 */
type GroupItem = {
  id: string;
  assetId: string;
  at: Vec2;
  rotationDeg?: number;
  /** 올려놓을 가구. 이때 at은 그 가구의 로컬 좌표다 */
  on?: string;
};

type GroupBase = {
  /** 넉넉한 구성부터 적는다. 자리가 없으면 뒤의 구성을 쓴다 */
  variants: readonly (readonly GroupItem[])[];
  /** 1 m 멀어질 때마다 깎는 점수. 음수면 멀수록 좋다 */
  pull?: Partial<Record<Landmark, number>>;
  cornerBonus?: number;
  /** 걸어 다닐 바닥(m²)이 이만큼 남았을 때만 더하는 가구. 넓은 방이 휑하지 않게 한다 */
  needsFreeArea?: number;
  /** 놓지 못했을 때 깎는 점수. 클수록 먼저 지킨다 */
  importance: number;
  /** 이 가운데 한 곳은 현관에서 걸어갈 수 있어야 한다 */
  access?: readonly Vec2[];
};

export type Group = GroupBase & (
  | { anchor: "wall" | "free" }
  /** 북쪽 벽이나 창문 앞에 거는 가구. at은 [벽을 따라가는 거리, 바닥에서의 높이] */
  | { anchor: "north-wall" | "window" }
);

export type Recipe = {
  groups: readonly Group[];
  labels: readonly { itemId: string; text: string }[];
  placements: readonly { itemId: string; name: string }[];
};

const BED: GroupItem = { id: "bed", assetId: "bed-110", at: [0, 1] };
const BED_ACCESS: readonly Vec2[] = [[-0.9, 1], [0.9, 1]];
const bookcaseAt = (at: Vec2, rotationDeg: number, tops: readonly GroupItem[]): GroupItem[] =>
  [{ id: "bookcase", assetId: "bookcase-110", at, rotationDeg }, ...tops];
const on = (parent: string, id: string, assetId: string, at: Vec2, rotationDeg = 0): GroupItem => ({ id, assetId, at, rotationDeg, on: parent });
const single = (id: string, assetId: string, depth: number): readonly (readonly GroupItem[])[] => [[{ id, assetId, at: [0, depth / 2] }]];

const SHOES: Group = { anchor: "wall", variants: single("shoe-cabinet", "shoe-cabinet-65", 0.3), pull: { door: 3 }, importance: 8 };
const PLANT: Group = { anchor: "wall", variants: single("plant", "plant-45", 0.45), cornerBonus: 1.5, pull: { window: 0.2 }, importance: 2 };
/** 넓은 방에만 더하는 휴식 공간 */
const LOUNGE: Group = {
  anchor: "wall", importance: 10, needsFreeArea: 6.5, pull: { door: -0.3 },
  variants: [[{ id: "sofa", assetId: "sofa-130", at: [0, 0.36] }, { id: "sofa-table", assetId: "coffee-table-60", at: [0, 1.45] }, { id: "sofa-rug", assetId: "rug-round-150", at: [0, 1.5] }]],
  access: [[-0.8, 1.1], [0.8, 1.1], [0, 2]],
};
const LAMP_AND_PLANT = [on("bookcase", "bookcase-lamp", "table-lamp-22", [0.35, 0]), on("bookcase", "bookcase-plant", "plant-25", [-0.35, 0])];

export const RECIPES: Record<string, Recipe> = {
  wfh: {
    groups: [
      {
        anchor: "wall", importance: 100, pull: { window: 2 }, access: [[-0.65, 1], [0.65, 1], [0, 1.5]],
        variants: [[
          { id: "desk", assetId: "desk-220", at: [0, 0.325] },
          on("desk", "monitor", "monitor-80", [0, 0.02]),
          on("desk", "desk-lamp", "table-lamp-22", [0.72, -0.12]),
          on("desk", "desk-books", "books-30", [-0.8, -0.15]),
          on("desk", "speaker-left", "speaker-18", [-0.53, -0.1]),
          on("desk", "speaker-right", "speaker-18", [0.51, -0.1]),
          { id: "chair", assetId: "chair-60", at: [0, 1.06], rotationDeg: 180 },
        ], [
          { id: "desk", assetId: "desk-120", at: [0, 0.3] },
          on("desk", "monitor", "monitor-80", [-0.12, 0]),
          on("desk", "desk-lamp", "table-lamp-22", [0.46, -0.12]),
          { id: "chair", assetId: "chair-60", at: [0, 1.0], rotationDeg: 180 },
        ]],
      },
      {
        anchor: "wall", importance: 100, cornerBonus: 1.5, pull: { window: -0.4 }, access: BED_ACCESS,
        variants: [[BED, ...bookcaseAt([0, 2.17], 0, LAMP_AND_PLANT)], [BED]],
      },
      SHOES,
      { anchor: "wall", importance: 6, variants: [bookcaseAt([0, 0.15], 0, LAMP_AND_PLANT)], pull: { window: 0.3 } },
      { anchor: "north-wall", importance: 3, variants: [[{ id: "shelf", assetId: "wall-shelf-90", at: [0, 1.35] }]] },
      { anchor: "free", importance: 3, variants: [[{ id: "rug", assetId: "rug-160", at: [0, 0] }]], pull: { window: 1.2 } },
      LOUNGE,
      PLANT,
      { anchor: "wall", importance: 2, variants: single("floor-lamp", "floor-lamp-35", 0.35), pull: { window: 0.5 }, cornerBonus: 0.5 },
      { anchor: "wall", importance: 1.5, variants: single("trash-can", "trash-can-28", 0.3), pull: { window: 0.2, kitchen: 0.4 } },
      { anchor: "free", importance: 1.5, variants: [[{ id: "pouf", assetId: "pouf-50", at: [0, 0] }]], pull: { window: 0.3 } },
    ],
    labels: [{ itemId: "desk", text: "데스크" }, { itemId: "shelf", text: "수납 선반" }],
    placements: [{ itemId: "desk", name: "데스크" }, { itemId: "bed", name: "침대" }, { itemId: "bookcase", name: "책장" }],
  },
  cat: {
    groups: [
      { anchor: "window", importance: 50, variants: [[{ id: "hammock", assetId: "cat-hammock-70", at: [0, 0.86] }]] },
      {
        anchor: "wall", importance: 100, cornerBonus: 1.5, pull: { window: 0.6 }, access: BED_ACCESS,
        variants: [[BED, ...bookcaseAt([0, 2.17], 0, LAMP_AND_PLANT)], [BED]],
      },
      SHOES,
      { anchor: "wall", importance: 40, cornerBonus: 1, variants: single("cat-tower", "cat-tower-55", 0.55), pull: { window: 1 } },
      {
        anchor: "wall", importance: 60, access: [[-0.8, 1.1], [0.8, 1.1], [0, 2]],
        variants: [
          [{ id: "sofa", assetId: "sofa-130", at: [0, 0.36] }, { id: "table", assetId: "coffee-table-60", at: [0, 1.53] }, { id: "rug", assetId: "rug-round-150", at: [0, 1.6] }],
          [{ id: "sofa", assetId: "sofa-130", at: [0, 0.36] }, { id: "table", assetId: "coffee-table-60", at: [0, 1.45] }],
          [{ id: "sofa", assetId: "sofa-130", at: [0, 0.36] }],
        ],
      },
      { anchor: "wall", importance: 6, variants: [bookcaseAt([0, 0.15], 0, LAMP_AND_PLANT)], pull: { window: 0.3 } },
      {
        anchor: "north-wall", importance: 8,
        variants: [[{ id: "cat-step-low", assetId: "cat-step-40", at: [0, 1.1] }, { id: "cat-step-high", assetId: "cat-step-40", at: [0.35, 1.55] }]],
      },
      { anchor: "free", importance: 3, variants: [[{ id: "cat", assetId: "cat-40", at: [0, 0], rotationDeg: 30 }]], pull: { window: 0.6 } },
      PLANT,
      { anchor: "wall", importance: 2, variants: single("cardboard-box", "cardboard-box-55", 0.4), pull: { kitchen: -0.2 } },
    ],
    labels: [{ itemId: "hammock", text: "창가 해먹" }, { itemId: "cat-step-high", text: "캣워크" }],
    placements: [{ itemId: "cat-tower", name: "캣타워" }, { itemId: "sofa", name: "소파" }, { itemId: "bed", name: "침대" }],
  },
  "home-cafe": {
    groups: [
      {
        anchor: "wall", importance: 100, pull: { window: 2 }, access: [[-0.8, 1.05], [0.8, 1.05], [0, 1.4]],
        variants: [[
          { id: "bar-table", assetId: "bar-table-200", at: [0, 0.21] },
          { id: "stool-north", assetId: "stool-36", at: [0.42, 0.72], rotationDeg: 180 },
          { id: "stool-south", assetId: "stool-36", at: [-0.42, 0.72], rotationDeg: 180 },
        ], [
          { id: "bar-table", assetId: "bar-table-120", at: [0, 0.2] },
          { id: "stool-north", assetId: "stool-36", at: [0.28, 0.7], rotationDeg: 180 },
          { id: "stool-south", assetId: "stool-36", at: [-0.28, 0.7], rotationDeg: 180 },
        ]],
      },
      { anchor: "wall", importance: 100, cornerBonus: 1, variants: [[BED]], access: BED_ACCESS },
      {
        anchor: "wall", importance: 60, pull: { kitchen: 1.5 }, access: [[0, 0.75]],
        variants: [[
          { id: "sideboard", assetId: "sideboard-110", at: [0, 0.2] },
          on("sideboard", "coffee-machine", "coffee-machine-35", [-0.2, 0]),
          on("sideboard", "toaster", "toaster-25", [0.11, 0]),
          on("sideboard", "sideboard-plant", "plant-25", [0.36, 0]),
        ]],
      },
      SHOES,
      {
        anchor: "wall", importance: 20, pull: { door: 0.3 }, access: [[-0.7, 1], [0.7, 1], [0, 1.8]],
        variants: [
          [{ id: "lounge-chair", assetId: "lounge-chair-70", at: [0, 0.38] }, { id: "table", assetId: "coffee-table-60", at: [0.45, 1.12] }, { id: "rug", assetId: "rug-round-150", at: [0.1, 0.85] }],
          [{ id: "lounge-chair", assetId: "lounge-chair-70", at: [0, 0.38] }],
        ],
      },
      { anchor: "north-wall", importance: 3, variants: [[{ id: "shelf", assetId: "wall-shelf-90", at: [0, 1.5] }]] },
      {
        anchor: "wall", importance: 8, pull: { window: 0.4 },
        variants: [bookcaseAt([0, 0.15], 0, [
          on("bookcase", "bookcase-lamp", "table-lamp-22", [0.35, 0]), on("bookcase", "bookcase-books", "books-30", [-0.25, 0]), on("bookcase", "radio", "radio-28", [0.075, 0]),
        ])],
      },
      LOUNGE,
      { anchor: "wall", importance: 2, variants: single("coat-rack", "coat-rack-45", 0.45), pull: { door: 1 } },
      PLANT,
    ],
    labels: [{ itemId: "bar-table", text: "바 테이블" }, { itemId: "coffee-machine", text: "커피 스테이션" }],
    placements: [{ itemId: "bar-table", name: "바 테이블" }, { itemId: "sideboard", name: "커피 수납장" }, { itemId: "lounge-chair", name: "라운지 체어" }],
  },
};

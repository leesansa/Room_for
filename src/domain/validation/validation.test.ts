import { describe, expect, it } from "vitest";
import type { FurnitureAsset } from "../schema/asset";
import type { Floorplan } from "../schema/floorplan";
import type { Layout } from "../schema/layout";
import type { PlacedItem } from "../schema/placed-item";
import { createTestFloorplan } from "../test-floorplan";
import { validateFloorplan } from "./validate-floorplan";
import { validateLayout } from "./validate-layout";

const edit = (change: (plan: Floorplan) => void): string => {
  const plan = createTestFloorplan();
  change(plan);
  return validateFloorplan(plan).join("\n");
};
const wallOf = (plan: Floorplan, id: string) => {
  const wall = plan.walls.find((candidate) => candidate.id === id);
  if (!wall) throw new Error(id);
  return wall;
};
const openingOf = (plan: Floorplan, id: string) => {
  const opening = wallOf(plan, id).openings[0];
  if (!opening) throw new Error(id);
  return opening;
};

describe("validateFloorplan", () => {
  it("올바른 도면은 통과한다", () => expect(validateFloorplan(createTestFloorplan())).toEqual([]));

  it.each<[string, string, (plan: Floorplan) => void]>([
    ["없는 노드", "없는 노드", (p) => { wallOf(p, "north").to = "zz"; }],
    ["중복 id", "중복", (p) => { wallOf(p, "north").id = "east"; }],
    ["없는 cutaway 벽", "cutaway", (p) => { p.cutawayWallIds = ["none"]; }],
    ["비직교 벽(예각·둔각)", "평행", (p) => { p.nodes.b = [4, 0.5]; }],
    ["길이 0인 벽", "평행", (p) => { p.nodes.b = [0, 0]; }],
    ["반시계 방 경계", "시계방향", (p) => { p.rooms[0]?.boundary.reverse(); }],
    ["코너를 침범한 문", "닿습니다", (p) => { openingOf(p, "south").offset = 0.05; }],
    ["벽 끝을 넘는 문", "침범", (p) => { openingOf(p, "south").offset = 3.2; }],
    ["서로 닿는 개구부", "닿습니다", (p) => { wallOf(p, "north").openings.push({ id: "win-2", type: "window", offset: 2.2, width: 0.5, height: 1, sillHeight: 0.9 }); }],
    ["천장에 닿는 창문", "천장", (p) => { openingOf(p, "north").height = 1.5; }],
    ["방에 접하지 않은 벽", "방 1~2개", (p) => { p.nodes.e = [6, 0]; p.nodes.f = [6, 1]; p.walls.push({ id: "lone", from: "e", to: "f", thickness: 0.2, openings: [] }); }],
    ["중복 벽", "공유 노드", (p) => { p.walls.push({ ...wallOf(p, "north"), id: "north-2", openings: [] }); }],
    ["접합부보다 짧은 벽", "짧습니다", (p) => { p.nodes.b = [0.15, 0]; p.nodes.c = [0.15, 3]; }],
    ["소수점 오차로 떨어져 보이는 개구부", "닿습니다", (p) => {
      const base = { type: "window", height: 1, sillHeight: 0.9 } as const;
      wallOf(p, "north").openings = [{ ...base, id: "w1", offset: 0.7, width: 0.1 }, { ...base, id: "w2", offset: 0.8, width: 1.2 }];
    }],
    ["면적이 겹친 방", "면적이 겹칩니다", (p) => { p.rooms.push({ id: "copy", name: "겹침", boundary: ["a", "b", "c", "d"] }); }],
    ["같은 노드를 두 번 지나는 경계", "두 번", (p) => { p.rooms[0]?.boundary.push("a"); }],
    ["표기 면적 불일치", "면적", (p) => { p.nominalAreaSqm = 20; }],
  ])("%s은 거부한다", (_name, message, change) => expect(edit(change)).toContain(message));

  it("T자 접합에서 중간 노드를 생략한 방 경계는 거부한다", () => {
    expect(edit((plan) => {
      plan.nodes.m = [2, 0];
      const north = wallOf(plan, "north");
      north.openings = [];
      north.to = "m";
      plan.walls.push({ ...north, id: "north-2", from: "m", to: "b", thickness: 0.3 });
    })).toMatch(/두께가 같아야[\s\S]*정확히 하나/);
  });
});

describe("validateLayout", () => {
  const assets: Record<string, FurnitureAsset> = {
    box: { schemaVersion: 1, id: "box", name: "상자", shape: "books", dimensions: { w: 0.6, d: 0.6, h: 0.6 } },
    rug: { schemaVersion: 1, id: "rug", name: "러그", shape: "rug", dimensions: { w: 1, d: 1, h: 0.02 } },
    step: { schemaVersion: 1, id: "step", name: "발판", shape: "cat-step", dimensions: { w: 0.4, d: 0.25, h: 0.05 } },
    pole: { schemaVersion: 1, id: "pole", name: "기둥", shape: "plant", dimensions: { w: 0.2, d: 0.2, h: 3 } },
  };
  const floor = (id: string, x: number, z: number, assetId = "box"): PlacedItem =>
    ({ id, assetId, rotationDeg: 0, mount: { type: "floor", at: [x, z] } });
  const check = (items: PlacedItem[], itemId = "a", clearances: Layout["clearances"] = []): string => {
    const layout: Layout = { schemaVersion: 1, floorplanId: "test", presetId: "p", items, labels: [], placements: [{ itemId, name: "상자", location: "안" }], clearances };
    return validateLayout(createTestFloorplan(), layout, assets).join("\n");
  };

  it("치수 배지는 있는 가구 사이의 트인 간격만 잰다", () => {
    const between = (first: string, second: string): Layout["clearances"] => [{ label: "사이", betweenItemIds: [first, second] }];
    const pair = [floor("a", 0.6, 1), floor("b", 3, 1)];
    expect(check(pair, "a", between("a", "b"))).toBe("");
    expect(check(pair, "a", between("a", "ghost"))).toContain("치수 배지가 없는 가구");
    expect(check(pair, "a", between("a", "a"))).toContain("간격이 없습니다");
    expect(check([...pair, floor("c", 1.8, 1)], "a", between("a", "b"))).toContain("가구가 막습니다");
  });

  it("겹치지 않는 배치는 통과한다", () => expect(check([floor("a", 1, 1), floor("b", 2, 1)])).toBe(""));
  it("문 앞의 러그는 허용한다", () => expect(check([floor("a", 2.5, 2.2, "rug")])).toBe(""));

  it("문보다 높은 벽걸이는 문을 막지 않는다", () => {
    const shelf = (height: number): PlacedItem[] =>
      [{ ...floor("a", 0, 0, "step"), mount: { type: "wall", wallId: "south", offset: 1.5, height, side: "right" } }];
    expect(check(shelf(2.1))).toBe("");
    expect(check(shelf(1.5))).toContain("문을 막습니다");
  });

  it.each<[string, string, PlacedItem[]]>([
    ["상판 밖에 뜬 소품", "받침", [floor("b", 1, 1), { ...floor("a", 0, 0, "step"), mount: { type: "surface", itemId: "b", at: [0, 0.6] } }]],
    ["벽을 벗어난 벽걸이", "받침", [{ ...floor("a", 0, 0, "step"), mount: { type: "wall", wallId: "north", offset: 4.2, height: 1.5, side: "right" } }]],
    ["중복 id", "중복", [floor("a", 1, 1), floor("a", 2, 1)]],
    ["없는 에셋", "없는 에셋", [floor("a", 1, 1, "none")]],
    ["없는 벽", "없는 벽", [{ ...floor("a", 1, 1), mount: { type: "wall", wallId: "none", offset: 1, height: 1, side: "left" } }]],
    ["순환 참조", "바닥 가구 위", [{ ...floor("a", 1, 1), mount: { type: "surface", itemId: "a", at: [0, 0] } }]],
    ["겹친 가구", "겹칩니다", [floor("a", 1, 1), floor("b", 1.2, 1)]],
    ["방 이탈", "벗어납니다", [floor("a", 9, 1)]],
    ["벽 관통", "뚫습니다", [floor("a", 0.35, 1)]],
    ["천장 초과", "높습니다", [floor("a", 1, 1, "pole")]],
    ["문 막힘", "문을 막습니다", [floor("a", 2.5, 2.4)]],
  ])("%s을 찾는다", (_name, message, items) => expect(check(items)).toContain(message));

  it("배치 표가 없는 가구를 가리키면 찾는다", () => expect(check([floor("a", 1, 1)], "none")).toContain("배치 표"));
});

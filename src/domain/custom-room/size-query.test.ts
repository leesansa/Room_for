import { describe, expect, it } from "vitest";
import { validateFloorplan } from "../validation/validate-floorplan";
import { DEFAULT_SIZE, fitOpenings, parseSizeQuery, type RoomSizeCm, toStudioSize, writeSizeQuery } from "./size-query";
import { buildStudioFloorplan } from "./studio";

const parse = (query: string) => parseSizeQuery(new URLSearchParams(query));

describe("parseSizeQuery", () => {
  it("쿼리가 없으면 기본 방이다", () => expect(parse("")).toEqual({ size: DEFAULT_SIZE, isRejected: false }));

  it.each(["w=9999", "w=abc", "w=-5", "w=1e3", "d=100", "w=400&d=300"])("만들 수 없는 크기는 기본 방으로 연다: %s", (query) =>
    expect(parse(query)).toEqual({ size: DEFAULT_SIZE, isRejected: true }));

  it("벽을 벗어난 문과 창문은 벽 안으로 옮긴다", () =>
    expect(parse("w=450&d=320&door=east&doorAt=900&win=9000&winAt=900").size)
      .toEqual({ width: 450, depth: 320, doorWall: "east", doorAt: 90, windowWidth: 240, windowAt: 50, isMirrored: false }));

  it("주소에 쓴 치수를 그대로 다시 읽고 다른 쿼리를 남긴다", () => {
    for (const isMirrored of [true, false]) {
      const size: RoomSizeCm = { width: 620, depth: 410, doorWall: "south", doorAt: 480, windowWidth: 150, windowAt: 120, isMirrored };
      const url = new URL(writeSizeQuery("https://example.com/custom/cat?utm_source=x&w=1&flip=1", size));
      expect(url.searchParams.get("utm_source")).toBe("x");
      expect(parseSizeQuery(url.searchParams)).toEqual({ size, isRejected: false });
    }
  });
});

it.each(["east", "south"] as const)("%s 현관은 양 끝에 두어도 올바른 도면이다", (doorWall) => {
  for (const outline of [{ width: 400, depth: 350 }, { width: 467, depth: 300 }, { width: 700, depth: 500 }]) {
    for (const [doorAt, windowAt, windowWidth] of [[0, 0, 0], [999, 999, 999]] as const) {
      const size = fitOpenings({ ...outline, doorWall, doorAt, windowAt, windowWidth, isMirrored: false });
      expect(validateFloorplan(buildStudioFloorplan(toStudioSize(size)))).toEqual([]);
    }
  }
});

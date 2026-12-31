import type { Floorplan } from "../schema/floorplan";
import { getFloorplanBounds, getNode } from "./wall-shape";

/** 카메라가 들여다보는 쪽. 숨기는 세로 벽이 동쪽이면 1, 서쪽이면 -1 */
export function getViewSide(floorplan: Floorplan): 1 | -1 {
  const { min } = getFloorplanBounds(floorplan);
  const isWestHidden = floorplan.walls.some(({ id, from, to }) =>
    floorplan.cutawayWallIds.includes(id) && getNode(floorplan, from)[0] === min[0] && getNode(floorplan, to)[0] === min[0]);
  return isWestHidden ? -1 : 1;
}

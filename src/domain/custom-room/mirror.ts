import { getFloorplanBounds, getWallFrame } from "../floorplan/wall-shape";
import type { Floorplan } from "../schema/floorplan";
import type { Layout } from "../schema/layout";
import type { PlacedItem } from "../schema/placed-item";

/** 도면과 배치를 좌우로 뒤집는다. 벽의 방향도 함께 뒤집어 방 안쪽이 여전히 벽의 같은 편에 있다 */
export function mirrorRoom<T extends Layout>(floorplan: Floorplan, layouts: readonly T[]): { floorplan: Floorplan; layouts: T[] } {
  const { min, max } = getFloorplanBounds(floorplan);
  const flipX = (x: number): number => min[0] + max[0] - x;
  const lengthOf = (wallId: string): number => {
    const wall = floorplan.walls.find(({ id }) => id === wallId);
    if (!wall) throw new Error(`없는 벽입니다: ${wallId}`);
    return getWallFrame(floorplan, wall).length;
  };
  const flipItem = (item: PlacedItem): PlacedItem => {
    const { mount } = item;
    const rotationDeg = -item.rotationDeg;
    switch (mount.type) {
      case "floor": return { ...item, rotationDeg, mount: { ...mount, at: [flipX(mount.at[0]), mount.at[1]] } };
      case "wall": return { ...item, rotationDeg, mount: { ...mount, offset: lengthOf(mount.wallId) - mount.offset } };
      case "surface": return { ...item, rotationDeg, mount: { ...mount, at: [-mount.at[0], mount.at[1]] } };
    }
  };

  return {
    floorplan: {
      ...floorplan,
      nodes: Object.fromEntries(Object.entries(floorplan.nodes).map(([id, [x, z]]) => [id, [flipX(x), z]])),
      walls: floorplan.walls.map((wall) => ({
        ...wall, from: wall.to, to: wall.from,
        openings: wall.openings.map((opening) => {
          const offset = lengthOf(wall.id) - opening.offset - opening.width;
          return opening.type === "door" ? { ...opening, offset, hinge: opening.hinge === "start" ? "end" : "start" } : { ...opening, offset };
        }),
      })),
      rooms: floorplan.rooms.map((room) => ({ ...room, boundary: [...room.boundary].reverse() })),
      fixtures: floorplan.fixtures.map(flipItem),
    },
    layouts: layouts.map((layout) => ({ ...layout, items: layout.items.map(flipItem) })),
  };
}

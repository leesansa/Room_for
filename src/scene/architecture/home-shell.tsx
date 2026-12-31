import { useEffect, useMemo } from "react";
import { ExtrudeGeometry } from "three";
import { buildWallShape, wallPoint } from "@/domain/floorplan/wall-shape";
import type { Floorplan } from "@/domain/schema/floorplan";
import { isTap } from "../furniture/item-hit-box";
import type { Part } from "../furniture/parts";
import { PartsMesh } from "../furniture/parts-mesh";
import { SELECTION_COLOR } from "../materials/colors";
import { homeWallMaterial, slabMaterial, wallTopMaterial } from "../materials/shared-materials";
import { buildRoomShape, Floor } from "./room-shell";
import { buildWallGeometry } from "./wall-geometry";

const SLAB_THICKNESS = 0.14;
/** 바닥재와 슬래브 윗면이 같은 높이에서 깜빡이는 것을 막는다 */
const SLAB_GAP = 0.005;
const DOOR_THICKNESS = 0.05;

type HomeShellProps = {
  /** 천장 높이를 낮춘 도면. 벽이 그 높이에서 잘려 안쪽 방이 보인다 */
  floorplan: Floorplan;
  onSelectRoom: (roomId: string) => void;
};

/** 방이 여러 개인 집. 벽이 많아 벽끼리, 문과 창끼리 한 형상으로 합쳐 드로우콜을 줄인다 */
export function HomeShell({ floorplan, onSelectRoom }: HomeShellProps) {
  const [walls, slab] = useMemo(() => [
    buildWallGeometry(floorplan.walls.flatMap((wall) => buildWallShape(floorplan, wall).prisms)
      // 바깥벽이 슬래브 옆면까지 내려와야 바닥이 떠 보이지 않는다
      .map((prism) => (prism.y0 === 0 ? { ...prism, y0: -SLAB_THICKNESS - SLAB_GAP } : prism))),
    new ExtrudeGeometry(floorplan.rooms.map((room) => buildRoomShape(floorplan, room)), { depth: SLAB_THICKNESS, bevelEnabled: false })
      .rotateX(-Math.PI / 2).translate(0, -SLAB_THICKNESS - SLAB_GAP, 0),
  ], [floorplan]);
  useEffect(() => () => {
    walls.dispose();
    slab.dispose();
  }, [walls, slab]);
  const openings = useMemo(() => buildOpenings(floorplan), [floorplan]);

  return (
    <>
      <mesh geometry={slab} material={slabMaterial} receiveShadow dispose={null} />
      {floorplan.rooms.map((room) => (
        <Floor
          key={room.id}
          floorplan={floorplan}
          room={room}
          material={room.floorMaterial ?? "oak"}
          onClick={(event) => {
            event.stopPropagation();
            if (isTap(event)) onSelectRoom(room.id);
          }}
        />
      ))}
      <mesh geometry={walls} material={[homeWallMaterial, wallTopMaterial]} castShadow receiveShadow dispose={null} />
      <PartsMesh parts={openings} accentColor={SELECTION_COLOR} />
    </>
  );
}

/** 벽이 X/Z축에 평행하므로 돌리지 않고 가로세로만 바꿔 놓는다 */
function buildOpenings(floorplan: Floorplan): Part[] {
  return floorplan.walls.flatMap((wall) => {
    const shape = buildWallShape(floorplan, wall);
    const isAlongX = shape.dir[1] === 0;
    return wall.openings.flatMap((opening): Part[] => {
      if (opening.type === "passage") return [];
      const y = opening.type === "window" ? opening.sillHeight : 0;
      const height = Math.min(opening.height, floorplan.ceilingHeight - y);
      const [x, z] = wallPoint(shape, opening.offset + opening.width / 2, 0);
      return [{
        kind: "box",
        size: isAlongX ? [opening.width, height, DOOR_THICKNESS] : [DOOR_THICKNESS, height, opening.width],
        at: [x, y, z],
        color: opening.type === "door" ? "wood" : "screen",
      }];
    });
  });
}

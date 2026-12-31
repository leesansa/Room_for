import type { ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import { Shape, ShapeGeometry } from "three";
import { buildWallShape, getFloorplanBounds, getNode, wallPoint, type WallShape } from "@/domain/floorplan/wall-shape";
import type { FloorMaterial, Floorplan, Opening, Room } from "@/domain/schema/floorplan";
import type { Palette } from "@/domain/schema/preset";
import { isTap } from "../furniture/item-hit-box";
import { PartsMesh } from "../furniture/parts-mesh";
import { getFloorMaterial, shadowOnlyMaterial, slabMaterial, wallTopMaterial } from "../materials/shared-materials";
import { buildOpeningParts } from "./opening-parts";
import { buildWallGeometry } from "./wall-geometry";

const SLAB_THICKNESS = 0.14;
/** 바닥재와 슬래브 윗면이 같은 높이에서 깜빡이는 것을 막는다 */
const SLAB_GAP = 0.005;
const CEILING_THICKNESS = 0.05;
/** 벽 윗면에 빛이 새어 줄무늬가 생기지 않도록 천장을 벽보다 넓게 덮는다 */
const CEILING_OVERHANG = 0.4;

type RoomShellProps = { floorplan: Floorplan; palette: Palette; onWallTap: () => void };

export function RoomShell({ floorplan, palette, onWallTap }: RoomShellProps) {
  const walls = useMemo(
    () => floorplan.walls
      .filter((wall) => !floorplan.cutawayWallIds.includes(wall.id))
      .map((wall) => buildWallShape(floorplan, wall)),
    [floorplan],
  );
  const { min, max } = getFloorplanBounds(floorplan);
  const margin = Math.max(...floorplan.walls.map((wall) => wall.thickness)) / 2;
  const width = max[0] - min[0] + margin * 2;
  const depth = max[1] - min[1] + margin * 2;
  const centerX = (min[0] + max[0]) / 2;
  const centerZ = (min[1] + max[1]) / 2;

  return (
    <>
      <mesh position={[centerX, -SLAB_THICKNESS / 2 - SLAB_GAP, centerZ]} material={slabMaterial} receiveShadow>
        <boxGeometry args={[width, SLAB_THICKNESS, depth]} />
      </mesh>
      <mesh position={[centerX, floorplan.ceilingHeight + CEILING_THICKNESS / 2, centerZ]} material={shadowOnlyMaterial} castShadow>
        <boxGeometry args={[width + CEILING_OVERHANG, CEILING_THICKNESS, depth + CEILING_OVERHANG]} />
      </mesh>
      {floorplan.rooms.map((room) => (
        <Floor key={room.id} floorplan={floorplan} room={room} material={room.floorMaterial ?? palette.floorMaterial} />
      ))}
      {/* 벽이 누름을 막지 않으면 벽 뒤에 가려진 가구가 선택된다 */}
      <group onClick={(event) => {
        event.stopPropagation();
        if (isTap(event)) onWallTap();
      }}>
        {walls.map((shape) => <WallMesh key={shape.wall.id} shape={shape} palette={palette} />)}
      </group>
    </>
  );
}

export function buildRoomShape(floorplan: Floorplan, room: Room): Shape {
  const shape = new Shape();
  room.boundary.map((id) => getNode(floorplan, id)).forEach(([x, z], i) => {
    // Shape의 Y를 -z로 두고 눕혀야 좌우가 뒤집히지 않는다
    if (i === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  });
  return shape;
}

type FloorProps = { floorplan: Floorplan; room: Room; material: FloorMaterial; onClick?: (event: ThreeEvent<MouseEvent>) => void };

export function Floor({ floorplan, room, material, onClick }: FloorProps) {
  const geometry = useMemo(() => new ShapeGeometry(buildRoomShape(floorplan, room)).rotateX(-Math.PI / 2), [floorplan, room]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry} material={getFloorMaterial(material)} receiveShadow onClick={onClick} dispose={null} />;
}

function WallMesh({ shape, palette }: { shape: WallShape; palette: Palette }) {
  const geometry = useMemo(() => buildWallGeometry(shape.prisms), [shape]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <>
      <mesh geometry={geometry} castShadow receiveShadow>
        <meshStandardMaterial attach="material-0" color={palette.wallColor} roughness={1} />
        <primitive attach="material-1" object={wallTopMaterial} dispose={null} />
      </mesh>
      {shape.wall.openings.map((opening) => (
        <OpeningMesh key={opening.id} opening={opening} shape={shape} accentColor={palette.accentColor} />
      ))}
    </>
  );
}

function OpeningMesh({ opening, shape, accentColor }: { opening: Opening; shape: WallShape; accentColor: string }) {
  const parts = useMemo(() => buildOpeningParts(opening, shape.wall), [opening, shape]);
  const [x, z] = wallPoint(shape, opening.offset + opening.width / 2, 0);
  return (
    <group position={[x, 0, z]} rotation-y={Math.atan2(-shape.dir[1], shape.dir[0])}>
      <PartsMesh parts={parts} accentColor={accentColor} />
    </group>
  );
}

import { useMemo } from "react";
import { Object3D } from "three";
import type { TimeOfDay } from "@/domain/schema/preset";

type Mood = { sunColor: string; sunIntensity: number; skyColor: string; groundColor: string; skyIntensity: number; fillIntensity: number };

/** 일조 시뮬레이션이 아니라 분위기 값이다 */
const MOODS: Record<TimeOfDay, Mood> = {
  morning: { sunColor: "#ffe9c4", sunIntensity: 4.4, skyColor: "#ffffff", groundColor: "#fbe9d4", skyIntensity: 2.7, fillIntensity: 1.1 },
  sunset: { sunColor: "#ffc083", sunIntensity: 4.8, skyColor: "#fff1e0", groundColor: "#f0cdab", skyIntensity: 2.3, fillIntensity: 1 },
};

/** 서쪽 창으로 들어오는 방향. 방 중심 기준이며, 뒤집은 방에서는 X도 뒤집는다 */
const SUN_OFFSET = [-6, 4.6, -1.2] as const;
const FILL_OFFSET = [3, 5, 6] as const;
const SHADOW_EXTENT = 4.6;
const SHADOW_MAP_PX = 1024;

type RoomLightingProps = { time: TimeOfDay; center: readonly [number, number]; viewSide: 1 | -1 };

export function RoomLighting({ time, center: [x, z], viewSide }: RoomLightingProps) {
  const mood = MOODS[time];
  const target = useMemo(() => new Object3D(), []);
  return (
    <>
      <primitive object={target} position={[x, 0, z]} />
      <hemisphereLight args={[mood.skyColor, mood.groundColor, mood.skyIntensity]} />
      <directionalLight position={[x + FILL_OFFSET[0] * viewSide, FILL_OFFSET[1], z + FILL_OFFSET[2]]} target={target} intensity={mood.fillIntensity} />
      <directionalLight
        position={[x + SUN_OFFSET[0] * viewSide, SUN_OFFSET[1], z + SUN_OFFSET[2]]}
        target={target}
        color={mood.sunColor}
        intensity={mood.sunIntensity}
        castShadow
        shadow-mapSize={[SHADOW_MAP_PX, SHADOW_MAP_PX]}
        shadow-normalBias={0.02}
        shadow-bias={-0.0005}
      >
        <orthographicCamera attach="shadow-camera" args={[-SHADOW_EXTENT, SHADOW_EXTENT, SHADOW_EXTENT, -SHADOW_EXTENT, 0.5, 16]} />
      </directionalLight>
    </>
  );
}

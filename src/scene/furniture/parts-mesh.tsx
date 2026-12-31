import { useEffect, useMemo } from "react";
import { furnitureMaterial, glowMaterial } from "../materials/shared-materials";
import { buildPartsGeometry } from "./build-parts-geometry";
import type { Part } from "./parts";

type PartsMeshProps = { parts: readonly Part[]; accentColor: string };

export function PartsMesh({ parts, accentColor }: PartsMeshProps) {
  const [solid, glow] = useMemo(() => [
    buildPartsGeometry(parts.filter((part) => part.color !== "glow"), accentColor),
    buildPartsGeometry(parts.filter((part) => part.color === "glow"), accentColor),
  ], [parts, accentColor]);

  // StrictMode에서 해제 후 다시 쓰여도 three가 GPU 버퍼를 다시 올린다
  useEffect(() => () => {
    solid?.dispose();
    glow?.dispose();
  }, [solid, glow]);

  return (
    <>
      {solid && <mesh geometry={solid} material={furnitureMaterial} castShadow receiveShadow dispose={null} />}
      {glow && <mesh geometry={glow} material={glowMaterial} dispose={null} />}
    </>
  );
}

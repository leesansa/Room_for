import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

const eslint = new ESLint();
const RULES = ["import/no-restricted-paths", "no-restricted-imports"];

async function getViolations(filePath: string, importPath: string): Promise<number> {
  const [result] = await eslint.lintText(`import "${importPath}";\n`, { filePath });
  return result?.messages.filter(({ ruleId }) => ruleId && RULES.includes(ruleId)).length ?? 0;
}

describe("레이어 경계", () => {
  it.each([
    ["src/domain/schema/preset.ts", "three"],
    ["src/domain/schema/preset.ts", "../../ui/icons"],
    ["src/domain/schema/preset.ts", "../../../content/presets/wfh.json"],
    ["src/scene/camera/dollhouse-camera.tsx", "@/features/room-viewer/room-viewer"],
    ["src/scene/camera/dollhouse-camera.tsx", "zustand"],
    ["src/features/room-viewer/room-viewer.tsx", "../../server/catalog"],
    ["src/features/room-viewer/room-viewer.tsx", "@react-three/fiber"],
    ["src/app/layout.tsx", "@/scene/camera/dollhouse-camera"],
  ])("%s에서 %s은 막는다", async (file, target) => expect(await getViolations(file, target)).toBeGreaterThan(0));

  it.each([
    ["src/domain/schema/preset.ts", "zod"],
    ["src/domain/schema/preset.ts", "./common"],
    ["src/features/room-viewer/viewer-canvas.tsx", "@react-three/fiber"],
    ["src/app/layout.tsx", "@/features/room-viewer/room-viewer"],
  ])("%s에서 %s은 허용한다", async (file, target) => expect(await getViolations(file, target)).toBe(0));
}, 30_000);

import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    // e2e/*.spec.ts는 Playwright 전용이므로 수집하지 않는다
    include: ["src/**/*.test.ts", "content/**/*.test.ts", "eslint.config.test.ts"],
    coverage: {
      include: ["src/domain/**/*.ts", "src/scene/architecture/wall-geometry.ts", "src/features/room-viewer/url-state.ts"],
      thresholds: { lines: 90, branches: 85 },
    },
  },
});

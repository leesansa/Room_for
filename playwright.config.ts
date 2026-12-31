import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  workers: 4,
  timeout: 20_000,
  use: { baseURL: `http://localhost:${PORT}`, channel: "chrome" },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
    { name: "mobile", use: { ...devices["Pixel 7"], channel: "chrome" } },
  ],
  webServer: {
    command: `npm run build && npm run start -- -p ${PORT}`,
    port: PORT,
    // 가짜 키로 .env.local의 진짜 키를 가린다. AI 응답은 테스트가 대신하므로 요금이 들지 않는다
    env: { GEMINI_API_KEY: "e2e-placeholder" },
    reuseExistingServer: true,
    timeout: 180_000,
  },
});

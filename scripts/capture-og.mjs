// 프리셋별 공유 이미지를 public/og에 만든다. 가구나 배치를 바꾸면 다시 실행한다
// 사용법: npm run dev를 켠 채로 node scripts/capture-og.mjs [http://localhost:3000]
import { mkdir, readdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const ORIGIN = process.argv[2] ?? "http://localhost:3000";
const ROOT = join(import.meta.dirname, "..");
const SIZE = { width: 1200, height: 630 };

await mkdir(join(ROOT, "public/og"), { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
for (const floorplanId of await readdir(join(ROOT, "content/layouts"))) {
  for (const file of await readdir(join(ROOT, "content/layouts", floorplanId))) {
    const presetId = file.replace(".json", "");
    const page = await browser.newPage({ viewport: SIZE });
    await page.goto(`${ORIGIN}/rooms/${floorplanId}?preset=${presetId}`);
    await page.addStyleTag({ content: `
      .stage-grid { position: fixed !important; inset: 0; z-index: 50; aspect-ratio: auto !important; background-color: var(--color-surface); }
      .stage-grid button, nextjs-portal { display: none !important; }
    ` });
    await page.locator('[data-stage="ready"]').waitFor();
    // 모델이 모두 도착하고 바뀐 크기로 다시 그릴 때까지 기다린다
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1000);
    await page.screenshot({ path: join(ROOT, `public/og/${floorplanId}-${presetId}.jpg`), type: "jpeg", quality: 85 });
    await page.close();
  }
}
await browser.close();

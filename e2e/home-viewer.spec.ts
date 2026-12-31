import { expect, type Page, test } from "@playwright/test";

const HOME = "/homes/three-room";
/** docs/02 X-6의 모바일 드로우콜 예산 */
const MAX_DRAW_CALLS = 100;
const ready = (page: Page) => page.locator('[data-stage="ready"]');

test.beforeEach(async ({ page }) => {
  // 배포 주소를 검사할 때 방문으로 세지 않아야 한다
  await page.route("**/_vercel/insights/**", (route) => route.fulfill({ contentType: "text/javascript", body: "" }));
});

test("방을 고르면 크기를 알려 주고 집 전체로 돌아온다", async ({ page }) => {
  await page.goto(HOME);
  await expect(ready(page)).toBeVisible();
  const kitchen = page.getByRole("button", { name: /^주방/ });
  await kitchen.click();
  await expect(kitchen).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("status")).toHaveText(/^주방, \d+ × \d+ cm/);
  await page.getByRole("button", { name: "집 전체 보기" }).click();
  await expect(kitchen).toHaveAttribute("aria-pressed", "false");
});

test("처음 열면 집 전체가 화면을 채운다", async ({ page }) => {
  await page.goto(HOME);
  await expect(ready(page)).toBeVisible();
  const stageWidth = (await ready(page).boundingBox())?.width ?? 0;
  const left = (await page.locator("span", { hasText: /^방 2$/ }).first().boundingBox())?.x ?? 0;
  const right = (await page.locator("span", { hasText: /^방 3$/ }).first().boundingBox())?.x ?? 0;
  // 두 방의 거리 6.3 m ÷ 집 대각선 16.5 m × 여백 0.9 = 0.343
  expect((right - left) / stageWidth).toBeCloseTo(0.343, 2);
});

test("침실과 거실에 가구를 놓고, 끄면 빈 집을 보여 준다", async ({ page }) => {
  await page.goto(HOME);
  await expect(page.getByText("가구를 놓았어요")).toBeVisible();
  const shapes = page.getByRole("img", { name: "방 3개 아파트 2D 도면" }).locator("rect");
  const furnished = await shapes.count();
  await page.getByLabel("가구 보기").uncheck();
  await expect(page.getByText("가구를 놓았어요")).toBeHidden();
  expect(await shapes.count()).toBeLessThan(furnished);
});

test("3D에서 바닥을 누르면 그 방이 선택된다", async ({ page }) => {
  await page.goto(HOME);
  await expect(ready(page)).toBeVisible();
  const label = await page.locator("span", { hasText: /^거실$/ }).first().boundingBox();
  if (!label) throw new Error("거실 이름표가 없습니다");
  await page.mouse.click(label.x + label.width / 2, label.y + label.height / 2);
  await expect(page.getByRole("button", { name: /^거실/ })).toHaveAttribute("aria-pressed", "true");
});

test("드로우콜 예산을 지키고 다가간 뒤에는 그리지 않는다", async ({ page }) => {
  await page.addInitScript(() => {
    window.drawCounts = [];
    let count = 0;
    const proto = WebGL2RenderingContext.prototype;
    for (const name of ["drawArrays", "drawElements"] as const) {
      const original = proto[name] as (...args: unknown[]) => void;
      Object.assign(proto, { [name](this: WebGL2RenderingContext, ...args: unknown[]) {
        count += 1;
        original.apply(this, args);
      } });
    }
    const tick = (): void => {
      window.drawCounts.push(count);
      count = 0;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.goto(HOME);
  await expect(ready(page)).toBeVisible();
  await expect(page.getByText("가구를 놓았어요")).toBeVisible();
  await page.getByRole("button", { name: /^방 2/ }).click();
  await page.waitForFunction(() => window.drawCounts.length > 60 && window.drawCounts.slice(-20).every((count) => count === 0));
  const peak = await page.evaluate(() => Math.max(...window.drawCounts));
  test.info().annotations.push({ type: "peak-draw-calls", description: String(peak) });
  expect(peak).toBeGreaterThan(0);
  expect(peak).toBeLessThanOrEqual(MAX_DRAW_CALLS);
});

test("3D를 열 수 없으면 방 이름이 적힌 도면을 보여 준다", async ({ page }) => {
  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
  await page.goto(HOME);
  await expect(page.locator('[data-stage="failed"]').getByRole("img", { name: /2D 도면/ })).toContainText("거실");
});

test("없는 집은 404로 안내한다", async ({ page }) => {
  expect((await page.goto("/homes/none"))?.status()).toBe(404);
});

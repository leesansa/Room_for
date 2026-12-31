import { expect, type Page, test } from "@playwright/test";

const ready = (page: Page) => expect(page.locator('[data-stage="ready"]')).toBeVisible({ timeout: 15_000 });
const plan = (page: Page) => page.getByRole("img", { name: /2D 도면/ });

test.beforeEach(async ({ page }) => {
  await page.route("**/_vercel/insights/**", (route) => route.fulfill({ contentType: "text/javascript", body: "" }));
});

test("예시 방에서 들어가 크기를 바꾸면 도면과 주소가 바뀌고, 그 주소로 같은 방이 열린다", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/rooms/studio-6py/cat");
  await page.getByRole("link", { name: "내 방 크기로 꾸며 보기" }).click();
  await ready(page);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("반려묘 집사");

  await page.getByLabel("가로 (cm)").fill("620");
  await page.getByRole("radio", { name: "아래쪽" }).check();
  await expect(plan(page)).toContainText("6.2 m");
  await expect(page).toHaveURL(/\/custom\/cat\?.*w=620.*door=south/);

  await page.getByRole("radio", { name: "홈카페" }).click();
  await expect(page).toHaveURL(/\/custom\/home-cafe\?.*w=620/);
  await page.reload();
  await ready(page);
  await expect(page.getByLabel("가로 (cm)")).toHaveValue("620");
  await expect(plan(page)).toContainText("6.2 m");
  await expect(page.getByRole("term").filter({ hasText: "바 테이블" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test("창문을 오른쪽에 두면 뒤집힌 방이 열리고 주소로 공유된다", async ({ page }) => {
  await page.goto("/custom/wfh?utm_source=test");
  await ready(page);
  const windowSide = page.getByRole("group", { name: /창문이 있는 벽/ });
  await windowSide.getByRole("radio", { name: "오른쪽" }).check();
  await expect(page).toHaveURL(/utm_source=test.*flip=1/);
  await expect(page.getByRole("group", { name: /현관문이 있는 벽/ }).getByRole("radio", { name: "왼쪽" })).toBeChecked();
  await page.reload();
  await ready(page);
  await expect(windowSide.getByRole("radio", { name: "오른쪽" })).toBeChecked();
  await windowSide.getByRole("radio", { name: "왼쪽" }).check();
  await expect(page).not.toHaveURL(/flip/);
});

test("너무 작은 크기는 이유를 알려 주고 방을 그대로 둔다", async ({ page }) => {
  await page.goto("/custom/wfh");
  await ready(page);
  await page.getByLabel("가로 (cm)").fill("400");
  await expect(plan(page)).toContainText("4 m");
  await page.getByLabel("세로 (cm)").fill("300");
  await expect(page.getByText("14 m² 이상이어야 해요")).toBeVisible();
  await expect(plan(page)).toContainText("3.6 m");
});

test("쓸 수 없는 치수 주소는 기본 방으로 열고 알린다", async ({ page }) => {
  await page.goto("/custom/wfh?w=99999");
  await ready(page);
  await expect(page.getByText("기본 크기로 열었어요")).toBeVisible();
  await expect(plan(page)).toContainText("5.5 m");
  expect((await page.goto("/custom/none"))?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "없는 방이에요" })).toBeVisible();
});

import { expect, type Page, test } from "@playwright/test";

const HOME = "/homes/three-room";
const kitchenSize = (page: Page) => page.getByRole("listitem").filter({ has: page.getByLabel("주방 이름") }).locator("span");
const openEditor = async (page: Page): Promise<void> => {
  await page.goto(HOME);
  await expect(page.locator('[data-stage="ready"]')).toBeVisible();
  await page.getByRole("button", { name: "벽과 문 고치기" }).click();
};

test.beforeEach(async ({ page }) => {
  await page.route("**/_vercel/insights/**", (route) => route.fulfill({ contentType: "text/javascript", body: "" }));
});

test("벽을 끌면 방 크기가 바뀌고, 새로고침해도 남으며, 처음 도면으로 돌아간다", async ({ page }) => {
  await openEditor(page);
  const before = await kitchenSize(page).textContent();
  const wall = page.getByRole("button", { name: "주방 바깥벽" }).first();
  await wall.scrollIntoViewIfNeeded();
  const box = await wall.boundingBox();
  if (!box) throw new Error("벽이 화면에 없습니다");
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 10, y, { steps: 4 });
  await page.mouse.move(x + 20, y, { steps: 4 });
  await page.mouse.up();
  await expect(kitchenSize(page)).not.toHaveText(before ?? "");
  const after = await kitchenSize(page).textContent();

  await page.reload();
  await page.getByRole("button", { name: "벽과 문 고치기" }).click();
  await expect(kitchenSize(page)).toHaveText(after ?? "");
  await page.getByRole("button", { name: "처음 도면으로" }).click();
  await expect(kitchenSize(page)).toHaveText(before ?? "");
});

test("키보드로 벽을 옮기고 되돌린다", async ({ page }) => {
  await openEditor(page);
  const undo = page.getByRole("button", { name: "되돌리기" });
  await expect(undo).toBeDisabled();
  const before = await kitchenSize(page).textContent();
  await page.getByRole("button", { name: "주방 바깥벽" }).first().focus();
  await page.keyboard.press("ArrowRight");
  await expect(kitchenSize(page)).not.toHaveText(before ?? "");
  await undo.click();
  await expect(kitchenSize(page)).toHaveText(before ?? "");
});

test("창문을 더하고 너비를 바꾸고 뺀다", async ({ page }) => {
  await openEditor(page);
  const windows = page.getByRole("button", { name: "창문", exact: true });
  const count = await windows.count();
  await page.getByRole("button", { name: "주방 바깥벽" }).first().press("Enter");
  await page.getByRole("button", { name: "창문 더하기" }).click();
  await expect(windows).toHaveCount(count + 1);
  const width = page.getByLabel("너비 (cm)");
  await width.fill("9999");
  await width.press("Enter");
  await expect(page.getByText("그 너비로는 이 벽에 들어가지 않아요.")).toBeVisible();
  await expect(width).toHaveValue("120");
  await width.fill("150");
  await width.press("Enter");
  await expect(width).toHaveValue("150");
  await page.getByRole("button", { name: "창문 빼기" }).click();
  await expect(windows).toHaveCount(count);
});

test("면적과 방 이름을 고친다", async ({ page }) => {
  await openEditor(page);
  const before = await kitchenSize(page).textContent();
  const area = page.getByLabel("면적 (m²)");
  await area.fill("3");
  await area.press("Enter");
  await expect(area).toHaveValue("102");
  await area.fill("84");
  await area.press("Enter");
  await expect(kitchenSize(page)).not.toHaveText(before ?? "");
  await page.getByLabel("방 1 이름").fill("안방");
  await page.getByLabel("방 1 이름").press("Enter");
  await page.getByRole("button", { name: "다 고쳤어요" }).click();
  await expect(page.getByText("면적 84 m²")).toBeVisible();
  await expect(page.getByRole("button", { name: /^안방/ })).toBeVisible();
});

test("손상된 저장 값은 무시하고 원래 집을 연다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("room-for:home:three-room", '{"id":"three-room"'));
  await page.goto(HOME);
  await expect(page.getByText("면적 102 m²")).toBeVisible();
});

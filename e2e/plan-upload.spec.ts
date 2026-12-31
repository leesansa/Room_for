import { expect, type Page, test } from "@playwright/test";

const box = (x0: number, y0: number, x1: number, y1: number) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
/** 방끼리 몇 픽셀씩 어긋난 AI 응답 */
const READING = {
  isFloorplan: true, balconyExtensions: [],
  rooms: [
    { name: "거실", kind: "living", corners: box(100, 100, 502, 400) },
    { name: "안방", kind: "bedroom", corners: box(498, 103, 800, 398) },
    { name: "발코니", kind: "balcony", corners: box(101, 402, 799, 480) },
  ],
  openings: [
    { type: "door", from: { x: 500, y: 200 }, to: { x: 500, y: 270 }, opensToward: { x: 600, y: 230 } },
    { type: "window", from: { x: 250, y: 100 }, to: { x: 400, y: 100 }, opensToward: null },
    { type: "window", from: { x: 250, y: 900 }, to: { x: 400, y: 900 }, opensToward: null },
  ],
};

const makePng = (page: Page): Promise<string> => page.evaluate(() => {
  const canvas = Object.assign(document.createElement("canvas"), { width: 900, height: 600 });
  canvas.getContext("2d")?.strokeRect(100, 100, 700, 380);
  return canvas.toDataURL("image/png").split(",")[1] ?? "";
});
const fill = async (page: Page, area: string): Promise<void> => {
  const buffer = Buffer.from(await makePng(page), "base64");
  await page.getByLabel("평면도 그림").setInputFiles({ name: "plan.png", mimeType: "image/png", buffer });
  await page.getByLabel("전용면적", { exact: true }).fill(area);
  for (const checkbox of await page.getByRole("checkbox").all()) await checkbox.check();
};
const submit = (page: Page) => page.getByRole("button", { name: "3D 집 만들기" }).click();

test.beforeEach(async ({ page }) => {
  await page.route("**/_vercel/insights/**", (route) => route.fulfill({ contentType: "text/javascript", body: "" }));
  await page.goto("/homes/mine");
});

test("도면과 평수로 집을 만들고, 새로고침해도 남고, 바로 고칠 수 있다", async ({ page }) => {
  let sent: Buffer | null = null;
  await page.route("**/api/read-floorplan", (route) => { sent = route.request().postDataBuffer(); return route.fulfill({ json: READING }); });
  await fill(page, "15");
  await page.getByLabel("면적 단위").selectOption("평");
  await submit(page);

  await expect(page.getByRole("heading", { name: "내 집" })).toBeVisible();
  await expect(page.getByText("면적 49.6 m² (전용면적)")).toBeVisible();
  await expect(page.getByText("뺀 것: 문과 창문 1개")).toBeVisible();
  await expect(page.locator('[data-stage="ready"]')).toBeVisible();
  await expect(page.getByRole("button", { name: /^발코니/ })).toBeVisible();
  await expect(page.getByText("침실과 거실에 가구를 놓았어요")).toBeVisible();
  expect((sent as Buffer | null)?.subarray(0, 3).toString("hex")).toBe("ffd8ff");

  await page.reload();
  await expect(page.getByRole("button", { name: /^안방/ })).toBeVisible();
  await page.getByRole("button", { name: "벽과 문 고치기" }).click();
  await page.getByLabel("안방 이름").fill("서재");
  await page.getByLabel("안방 이름").press("Enter");
  await expect(page.getByLabel("서재 이름")).toBeVisible();
});

test("새 도면으로 바꾸면 전에 고친 내용이 남지 않는다", async ({ page }) => {
  await page.route("**/api/read-floorplan", (route) => route.fulfill({ json: READING }));
  await fill(page, "50");
  await submit(page);
  await page.getByRole("button", { name: "벽과 문 고치기" }).click();
  await page.getByLabel("안방 이름").fill("서재");
  await page.getByLabel("안방 이름").press("Enter");
  await page.getByRole("button", { name: "다 고쳤어요" }).click();
  await page.getByRole("button", { name: "다른 도면 올리기" }).click();
  await expect(page.getByText("고친 내용은 지워져요")).toBeVisible();
  await fill(page, "60");
  await submit(page);
  await expect(page.getByText("면적 60 m²")).toBeVisible();
  await expect(page.getByRole("button", { name: /^안방/ })).toBeVisible();
});

test("읽지 못하면 이유를 알리고 넣은 값을 남긴다", async ({ page }) => {
  await page.route("**/api/read-floorplan", (route) => route.fulfill({ status: 422 }));
  await fill(page, "5");
  await submit(page);
  await expect(page.getByRole("alert").filter({ hasText: "15~400" })).toBeVisible();
  await page.getByLabel("전용면적", { exact: true }).fill("50");
  await submit(page);
  await expect(page.getByRole("alert").filter({ hasText: "읽을 수 있는 평면도가 아니에요" })).toBeVisible();
  await expect(page.getByLabel("전용면적", { exact: true })).toHaveValue("50");
});

test("읽는 도중에 그만둘 수 있다", async ({ page }) => {
  await page.route("**/api/read-floorplan", () => undefined);
  await fill(page, "50");
  await submit(page);
  await page.getByRole("button", { name: "그만두기" }).click();
  await expect(page.getByRole("button", { name: "3D 집 만들기" })).toBeEnabled();
});

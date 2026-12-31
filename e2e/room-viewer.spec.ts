import { expect, type Page, test } from "@playwright/test";

const FLOORPLAN = "/rooms/studio-6py";
const ROOM = `${FLOORPLAN}/wfh`;
/** docs/02 X-6의 모바일 드로우콜 예산. 그림자 패스까지 합친 프레임 하나 기준 */
const MAX_DRAW_CALLS = 100;

const stage = (page: Page, status: string) => page.locator(`[data-stage="${status}"]`);
const openRoom = async (page: Page, path = ROOM): Promise<void> => {
  await page.goto(path);
  await expect(stage(page, "ready")).toBeVisible();
};

declare global {
  interface Window { drawCounts: number[]; vaq?: [string, { path?: string }?][] }
}

test.beforeEach(async ({ page }) => {
  // Vercel 밖에는 통계 스크립트가 없고, 배포 주소를 검사할 때는 방문으로 세지 않아야 한다
  await page.route("**/_vercel/insights/**", (route) => route.fulfill({ contentType: "text/javascript", body: "" }));
});

/** 프레임마다 WebGL 드로우콜 수를 기록한다 */
const countDrawCalls = (page: Page): Promise<unknown> => page.addInitScript(() => {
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

test("기본 주소는 재택근무 방을 콘솔 오류 없이 연다", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(stage(page, "ready")).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`${ROOM}$`));
  await expect(page.getByRole("heading", { level: 1 })).toContainText("재택근무");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test("키보드로 프리셋을 바꾸면 주소, 제목, 가구 배치가 함께 바뀐다", async ({ page }) => {
  await openRoom(page, `${ROOM}?utm_source=test`);
  await page.getByRole("radio", { name: "재택근무" }).focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(page).toHaveURL(/\/home-cafe\?utm_source=test$/);
  await expect(page).toHaveTitle(/홈카페/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("홈카페");
  await expect(page.getByRole("term").filter({ hasText: "바 테이블" })).toBeVisible();
  await expect(page.getByRole("term").filter({ hasText: "주방 앞 통로" })).toBeVisible();
});

test("프리셋을 바꿀 때마다 그 주소의 조회로 한 번씩 집계한다", async ({ page }) => {
  await openRoom(page);
  await page.getByRole("radio", { name: "반려묘 집사" }).click();
  await expect(page).toHaveURL(/\/cat$/);
  await expect.poll(() => page.evaluate(() =>
    window.vaq?.flatMap(([name, data]) => (name === "pageview" ? [data?.path] : [])))).toEqual([ROOM, `${FLOORPLAN}/cat`]);
});

test("공유 주소는 같은 프리셋을 서버 HTML부터 보여 준다", async ({ page, request }) => {
  const html = await (await request.get(`${FLOORPLAN}/cat`)).text();
  expect(html).toContain("반려묘 집사 배치");
  const imagePath = /property="og:image" content="https?:\/\/[^/"]+([^"]+)"/.exec(html)?.[1] ?? "";
  expect(imagePath).toContain("cat");
  expect((await request.get(imagePath)).headers()["content-type"]).toBe("image/jpeg");
  await openRoom(page, `${FLOORPLAN}/cat`);
  await expect(page.getByRole("radio", { name: "반려묘 집사" })).toBeChecked();
});

test("예전 쿼리 주소는 프리셋 주소로 넘기고 잘못된 값은 기본 프리셋으로 연다", async ({ page }) => {
  await openRoom(page, `${FLOORPLAN}?preset=cat&utm_source=test`);
  await expect(page).toHaveURL(/\/cat\?utm_source=test$/);
  await expect(page.getByRole("radio", { name: "반려묘 집사" })).toBeChecked();
  await openRoom(page, `${FLOORPLAN}?preset=../../etc`);
  await expect(page).toHaveURL(/\/wfh$/);
});

test("없는 도면과 프리셋은 404로 처리한다", async ({ page }) => {
  for (const path of ["/rooms/none", "/rooms/none/wfh", `${FLOORPLAN}/none`]) {
    expect((await page.goto(path))?.status()).toBe(404);
    await expect(page.getByRole("link", { name: "6평 원룸 보러 가기" })).toBeVisible();
  }
});

test("WebGL을 쓸 수 없어도 도면과 프리셋 전환이 동작한다", async ({ page }) => {
  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
  await page.goto(ROOM);
  await expect(stage(page, "failed")).toBeVisible();
  await page.getByRole("radio", { name: "홈카페" }).click();
  await expect(stage(page, "failed").getByRole("img", { name: /홈카페 배치/ })).toBeVisible();
  await page.getByLabel("치수를 볼 가구").selectOption("bed");
  await expect(page.getByText("200 cm", { exact: true })).toBeVisible();
});

test("사전 검사 뒤 실제 캔버스 생성만 실패해도 도면으로 바뀐다", async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext as (...args: unknown[]) => unknown;
    let isChecked = false;
    Object.assign(HTMLCanvasElement.prototype, { getContext(this: HTMLCanvasElement, ...args: unknown[]) {
      if (!String(args[0]).startsWith("webgl")) return original.apply(this, args);
      if (isChecked) return null;
      isChecked = true;
      return original.apply(this, args);
    } });
  });
  await page.goto(ROOM);
  await expect(stage(page, "failed")).toBeVisible();
});

test("3D에서 누른 가구의 치수를 보여 주고 빈 곳이나 프리셋을 누르면 푼다", async ({ page }) => {
  await openRoom(page, `${FLOORPLAN}/home-cafe`);
  const picker = page.getByLabel("치수를 볼 가구");
  const canvas = page.locator("canvas");
  // 두 번째 이름 라벨의 점이 커피 머신 위를 가리킨다
  const position = await page.locator("[data-stage] svg circle").nth(1).evaluate((dot) => ({ x: Number(dot.getAttribute("cx")), y: Number(dot.getAttribute("cy")) }));
  await canvas.click({ position });
  await expect(picker).toHaveValue("coffee-machine");
  await canvas.click({ position: { x: 5, y: 5 } });
  await expect(picker).toHaveValue("");

  await picker.selectOption("bed");
  await expect(page.getByText("200 cm", { exact: true })).toBeVisible();
  await page.getByRole("radio", { name: "재택근무" }).click();
  await expect(picker).toHaveValue("");
});

test("방을 돌리려고 끈 것은 선택으로 보지 않는다", async ({ page }) => {
  await openRoom(page);
  const box = await page.locator("canvas").boundingBox();
  if (!box) throw new Error("캔버스가 없습니다");
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 60, y, { steps: 4 });
  await page.mouse.up();
  await expect(page.getByLabel("치수를 볼 가구")).toHaveValue("");
});

test("밖에서 주소가 바뀌거나 뒤로 가면 방도 따라 바뀐다", async ({ page }) => {
  await openRoom(page);
  await page.evaluate(() => window.history.pushState(null, "", "cat"));
  await expect(page.getByRole("radio", { name: "반려묘 집사" })).toBeChecked();
  await page.goBack();
  await expect(page.getByRole("radio", { name: "재택근무" })).toBeChecked();
});

test("프리셋을 연달아 누르면 마지막 선택만 남는다", async ({ page }) => {
  await openRoom(page);
  await page.evaluate(() => {
    for (const id of ["cat", "home-cafe", "wfh", "cat", "home-cafe"]) document.querySelector<HTMLInputElement>(`input[value="${id}"]`)?.click();
  });
  await expect(page).toHaveURL(/\/home-cafe$/);
  await expect(page).toHaveTitle(/홈카페/);
  await expect(page.getByRole("radio", { name: "홈카페" })).toBeChecked();
});

test("가구 이동은 몇 프레임에 걸쳐 끝나고, 움직임 줄이기 설정이면 바로 바뀐다", async ({ page }) => {
  await countDrawCalls(page);
  await openRoom(page);
  const names = ["재택근무", "반려묘 집사", "홈카페"];
  const waitIdle = (): Promise<unknown> =>
    page.waitForFunction(() => window.drawCounts.length > 20 && window.drawCounts.slice(-20).every((count) => count === 0));
  const countFrames = async (name: string): Promise<number> => {
    await page.evaluate(() => { window.drawCounts = []; });
    await page.getByRole("radio", { name }).click();
    await waitIdle();
    return page.evaluate(() => window.drawCounts.filter((count) => count > 0).length);
  };
  // 모델을 모두 받아 두어 늦게 도착한 모델을 다시 그리는 프레임이 섞이지 않게 한다
  for (const name of [...names, ...names]) await countFrames(name);

  expect(await countFrames("반려묘 집사")).toBeGreaterThan(10);
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await countFrames("홈카페")).toBeLessThanOrEqual(6);
});

test("가구 모델을 받지 못해도 방이 열리고 다시 받아 온다", async ({ page }) => {
  let requests = 0;
  await page.route("**/models/bed-110.*.glb", (route) => {
    requests += 1;
    return requests === 1 ? route.abort() : route.continue();
  });
  const recovered = page.waitForResponse(/\/models\/bed-110\..*\.glb$/);
  await openRoom(page);
  expect((await recovered).ok()).toBe(true);
  expect(requests).toBe(2);
  await expect(stage(page, "ready")).toBeVisible();
});

test("컨텍스트를 잃으면 알리고 복원되면 다시 그린다", async ({ page }) => {
  await openRoom(page);
  const extension = await page.locator("canvas").evaluateHandle((canvas: HTMLCanvasElement) =>
    canvas.getContext("webgl2")?.getExtension("WEBGL_lose_context"));
  await extension.evaluate((value) => value?.loseContext());
  await expect(stage(page, "lost")).toBeVisible();
  await extension.evaluate((value) => value?.restoreContext());
  await expect(stage(page, "ready")).toBeVisible();
});

test("드로우콜 예산을 지키고 유휴 상태에서는 그리지 않는다", async ({ page }) => {
  await countDrawCalls(page);
  await openRoom(page);
  for (const name of ["반려묘 집사", "홈카페", "재택근무"]) await page.getByRole("radio", { name }).click();
  await page.getByRole("button", { name: "방을 왼쪽으로 돌리기" }).click();
  // 최근 20프레임 동안 한 번도 그리지 않으면 멈춘 것이다
  await page.waitForFunction(() => window.drawCounts.length > 60 && window.drawCounts.slice(-20).every((count) => count === 0));
  const peak = await page.evaluate(() => Math.max(...window.drawCounts));
  test.info().annotations.push({ type: "peak-draw-calls", description: String(peak) });
  expect(peak).toBeGreaterThan(0);
  expect(peak).toBeLessThanOrEqual(MAX_DRAW_CALLS);
});

test("출처 페이지는 GLB 가구의 제작자와 라이선스를 보여 주고, 뒤로 가면 보던 방이 열린다", async ({ page }) => {
  await openRoom(page, `${FLOORPLAN}/cat`);
  await page.getByRole("link", { name: "가구 모델 출처" }).click();
  await expect(page).toHaveURL(/\/credits$/);
  await expect(page).toHaveTitle(/가구 모델 출처/);
  await expect(page.getByRole("listitem").filter({ hasText: "침대" })).toContainText("Kenney");
  await expect(page.getByRole("link", { name: /라이선스/ })).toHaveAttribute("href", /creativecommons\.org/);
  await page.goBack();
  await expect(page).toHaveURL(/\/cat$/);
  await expect(stage(page, "ready")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("반려묘 집사");
});

for (const path of [`${FLOORPLAN}/cat`, "/custom/cat"]) {
  test(`${path}에서 스크롤하지 않고 도면으로 집 만들기로 갈 수 있다`, async ({ page }) => {
    await openRoom(page, path);
    const link = page.getByRole("link", { name: "도면으로 우리 집 만들기" });
    await expect(link).toBeInViewport({ ratio: 1 });
    await link.click();
    await expect(page).toHaveURL(/\/homes\/mine$/);
  });
}

for (const path of [`${FLOORPLAN}/cat`, "/custom/cat", "/homes/three-room"]) {
  test(`${path}에서 로고를 누르면 메인 화면으로 간다`, async ({ page }) => {
    await openRoom(page, path);
    await page.getByRole("link", { name: "Room For", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${ROOM}$`));
    await expect(page.getByRole("heading", { level: 1 })).toContainText("재택근무");
  });
}

test("프리셋을 바꾼 뒤에도 로고를 누르면 처음 프리셋으로 돌아간다", async ({ page }) => {
  await openRoom(page);
  await page.getByRole("radio", { name: "홈카페" }).click();
  await expect(page).toHaveURL(/\/home-cafe$/);
  await page.getByRole("link", { name: "Room For", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${ROOM}$`));
  await expect(page.getByRole("heading", { level: 1 })).toContainText("재택근무");
});

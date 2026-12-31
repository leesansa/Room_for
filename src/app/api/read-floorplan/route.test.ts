import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

vi.mock("server-only", () => ({}));

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const reading = { isFloorplan: true, balconyExtensions: [], rooms: [{ name: "거실", kind: "living", corners: [{ x: 1, y: 2 }] }], openings: [] };
const post = (body: Uint8Array<ArrayBuffer> = JPEG, site = "same-origin") =>
  POST(new Request("http://localhost/api/read-floorplan", { method: "POST", body, headers: { "sec-fetch-site": site } }));

const answer = (text: string, finishReason = "STOP"): Response =>
  Response.json({ candidates: [{ content: { role: "model", parts: [{ text }] }, finishReason }] });
const refuse = (code: number, message: string): Response => Response.json({ error: { code, message, status: "ERROR" } }, { status: code });
const api = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal("fetch", api);
  vi.stubEnv("GEMINI_API_KEY", "test-key");
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); api.mockReset(); });

describe("도면 읽기 API", () => {
  it("그림을 보내고 읽은 값을 돌려준다", async () => {
    api.mockResolvedValue(answer(JSON.stringify(reading)));
    const response = await post();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(reading);
    const body = JSON.parse(String(api.mock.calls[0]?.[1]?.body));
    expect(String(api.mock.calls[0]?.[0])).toContain("gemini-3.8-flash:generateContent");
    expect(body.contents[0].parts[0].inlineData.data).toBe(Buffer.from(JPEG).toString("base64"));
    expect(body.generationConfig.responseJsonSchema.required).toEqual(["isFloorplan", "rooms", "balconyExtensions", "openings"]);
  });

  it("다른 사이트, JPEG가 아닌 파일, 큰 파일은 AI로 보내지 않는다", async () => {
    expect((await post(JPEG, "cross-site")).status).toBe(403);
    expect((await post(new Uint8Array([1, 2, 3]))).status).toBe(400);
    expect((await post(new Uint8Array(4_000_001))).status).toBe(413);
    expect(api).not.toHaveBeenCalled();
  });

  it("키가 없으면 준비되지 않았다고 알린다", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    expect((await post()).status).toBe(503);
    expect(api).not.toHaveBeenCalled();
  });

  it("첫 모델이 붐비면 다음 모델로 읽고, 모두 붐비면 알린다", async () => {
    api.mockResolvedValueOnce(refuse(503, "high demand")).mockResolvedValueOnce(answer(JSON.stringify(reading)));
    expect((await post()).status).toBe(200);
    expect(String(api.mock.calls[1]?.[0])).toContain("gemini-3.6-flash:generateContent");
    api.mockImplementation(async () => refuse(429, "quota"));
    expect((await post()).status).toBe(429);
    expect(api).toHaveBeenCalledTimes(4);
  });

  it("도면이 아니거나, 끝까지 쓰지 못했거나, 오류가 나면 구분해서 알린다", async () => {
    api.mockResolvedValueOnce(answer(JSON.stringify({ isFloorplan: false, balconyExtensions: [], rooms: [], openings: [] })));
    expect((await post()).status).toBe(422);
    api.mockResolvedValueOnce(answer(JSON.stringify(reading), "SAFETY"));
    expect((await post()).status).toBe(502);
    api.mockResolvedValueOnce(answer('{"isFloorplan": tr', "MAX_TOKENS"));
    expect((await post()).status).toBe(502);
    api.mockResolvedValueOnce(answer('{"isFloorplan": true}'));
    expect((await post()).status).toBe(502);
    api.mockResolvedValueOnce(refuse(400, "API key not valid. API_KEY_INVALID"));
    expect((await post()).status).toBe(503);
  });
});

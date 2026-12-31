import { readFloorplan } from "@/server/read-floorplan";

export const maxDuration = 300;

/** Vercel이 받는 요청 크기(4.5 MB)보다 작게 둔다 */
const MAX_BYTES = 4_000_000;
const STATUS = { "not-a-plan": 422, busy: 429, "not-ready": 503, failed: 502 } as const;

/** JPEG 도면을 받아 읽은 값을 돌려준다. 그림은 저장하지 않는다 */
export async function POST(request: Request): Promise<Response> {
  // shortcut: 다른 사이트의 호출만 막는다. 사용 횟수 제한은 Vercel 방화벽으로 하고, 사용자별 한도는 DB가 생기면 넣는다
  if (request.headers.get("sec-fetch-site") !== "same-origin") return new Response(null, { status: 403 });
  if (Number(request.headers.get("content-length")) > MAX_BYTES) return new Response(null, { status: 413 });
  const image = Buffer.from(await request.arrayBuffer());
  if (image.length > MAX_BYTES) return new Response(null, { status: 413 });
  if (image.subarray(0, 3).toString("hex") !== "ffd8ff") return new Response(null, { status: 400 });

  const result = await readFloorplan(image, request.signal);
  return "reading" in result ? Response.json(result.reading) : new Response(null, { status: STATUS[result.failure] });
}

/** 글자와 벽선이 뭉개지지 않으면서 요청 크기 한도(4 MB)에 드는 길이 */
const MAX_EDGE = 2400;

export type PlanImage = { blob: Blob; width: number; height: number };

/** 고른 그림을 알맞은 크기의 JPEG로 바꾼다. 사진에 든 위치 정보도 이때 빠진다. 열 수 없는 파일이면 null */
export async function preparePlanImage(file: File): Promise<PlanImage | null> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return null;
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  const context = canvas.getContext("2d");
  if (!context) return null;
  // 투명한 배경은 JPEG에서 검게 바뀐다
  context.fillStyle = "#fff";
  context.fillRect(0, 0, width, height);
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
  return blob && { blob, width, height };
}

"use client";

import { useRef, useState } from "react";
import { AREA_RANGE } from "@/domain/home/edit-home";
import { type RepairedHome, repairReading, toImageScale } from "@/domain/home/repair-reading";
import { PlanReadingSchema } from "@/domain/schema/plan-reading";
import { preparePlanImage } from "../prepare-plan-image";

export const MY_HOME_ID = "my-home";
const SQM_PER_PYEONG = 3.305785;
const FIELD_CLASS = "min-h-12 rounded-lg border-2 border-accent bg-surface px-3 text-lg";
const RETRY = "도면을 읽지 못했어요. 잠시 뒤 다시 해 보세요.";
const MESSAGES: Record<number, string> = {
  400: "열 수 없는 그림이에요. 다른 파일로 해 보세요.",
  413: "그림이 너무 커요. 크기를 줄여서 다시 올려 주세요.",
  422: "읽을 수 있는 평면도가 아니에요. 비스듬하거나 입체로 그린 그림 말고, 위에서 똑바로 내려다본 도면을 올려 주세요.",
  429: "지금 사용하는 사람이 많아요. 잠시 뒤 다시 해 보세요.",
  503: "도면 읽기를 아직 준비하고 있어요.",
};

type PlanUploadFormProps = {
  isReady: boolean;
  /** 이미 만든 집이 있으면 새로 만들 때 지워진다고 알린다 */
  hasHome: boolean;
  onMade: (home: RepairedHome) => void;
};

export function PlanUploadForm({ isReady, hasHome, onMade }: PlanUploadFormProps) {
  const [file, setFile] = useState<File | null>(null);
  const [area, setArea] = useState("");
  const [unit, setUnit] = useState<"sqm" | "pyeong">("sqm");
  const [error, setError] = useState("");
  const [request, setRequest] = useState<AbortController | null>(null);
  const isReading = request !== null;
  const errorRef = useRef<HTMLParagraphElement>(null);

  const areaSqm = Math.round(Number(area) * (unit === "sqm" ? 1 : SQM_PER_PYEONG) * 100) / 100;

  const read = async (plan: File, signal: AbortSignal): Promise<string | null> => {
    const image = await preparePlanImage(plan);
    if (!image) return MESSAGES[400] ?? RETRY;
    const response = await fetch("/api/read-floorplan", { method: "POST", body: image.blob, headers: { "content-type": "image/jpeg" }, signal });
    if (!response.ok) return MESSAGES[response.status] ?? RETRY;
    const { data } = PlanReadingSchema.safeParse(await response.json());
    const home = data && repairReading(toImageScale(data, image), { id: MY_HOME_ID, name: "내 집", areaSqm, areaBasis: "inner" });
    if (!home) return "도면은 읽었지만 집으로 만들지 못했어요. 도면만 보이게 잘라서 다시 올려 주세요.";
    onMade(home);
    return null;
  };

  const handleSubmit = async (): Promise<void> => {
    if (!file || isReading) return;
    if (!(areaSqm >= AREA_RANGE[0] && areaSqm <= AREA_RANGE[1])) {
      setError(`전용면적은 ${AREA_RANGE.join("~")} m² 사이로 적어 주세요.`);
      return;
    }
    const controller = new AbortController();
    setError("");
    setRequest(controller);
    const message = await read(file, controller.signal).catch(() => (controller.signal.aborted ? "" : RETRY));
    setRequest(null);
    if (message) {
      setError(message);
      errorRef.current?.focus();
    }
  };

  return (
    <form
      aria-label="도면 올리기"
      onSubmit={(event) => { event.preventDefault(); void handleSubmit(); }}
      className="mt-6 grid gap-6"
    >
      {!isReady && <p className="rounded-lg bg-surface-muted p-3">{MESSAGES[503]}</p>}
      <fieldset disabled={isReading || !isReady} className="grid gap-6 disabled:opacity-60">
        <label className="font-bold">
          평면도 그림
          <input
            type="file"
            required
            accept="image/png,image/jpeg,image/webp"
            onChange={({ target }) => { setFile(target.files?.[0] ?? null); setError(""); }}
            className={`${FIELD_CLASS} mt-1 block w-full py-2 text-base font-normal file:mr-3 file:min-h-8 file:rounded file:border-0 file:bg-accent file:px-3 file:font-bold file:text-surface`}
          />
          <span className="mt-1 block text-sm font-normal">JPG, PNG, WebP. 위에서 내려다본 반듯한 도면 한 장이 가장 잘 읽혀요.</span>
        </label>
        <div>
          <div className="flex items-end gap-2">
            <label className="min-w-0 flex-1 font-bold">
              전용면적
              <input type="number" required inputMode="decimal" step="any" min={0} value={area} onChange={({ target }) => { setArea(target.value); setError(""); }} className={`${FIELD_CLASS} mt-1 block w-full`} />
            </label>
            <select aria-label="면적 단위" value={unit} onChange={({ target }) => setUnit(target.value === "pyeong" ? "pyeong" : "sqm")} className={`${FIELD_CLASS} font-bold`}>
              <option value="sqm">m²</option>
              <option value="pyeong">평</option>
            </select>
          </div>
          <p className="mt-1 text-sm">흔히 말하는 &lsquo;34평&rsquo;은 복도까지 더한 공급면적이에요. 계약서에 적힌 전용면적을 넣어야 크기가 맞아요. 발코니를 확장한 집인데 도면에 표시가 없으면 방이 조금 작게 나올 수 있어요.</p>
        </div>
        <label className="flex items-start gap-3">
          <input type="checkbox" required className="mt-1 size-5 shrink-0 accent-accent" />
          <span>18세 이상이에요.</span>
        </label>
        <label className="flex items-start gap-3">
          <input type="checkbox" required className="mt-1 size-5 shrink-0 accent-accent" />
          <span>
            도면 그림을 Google(미국)에 보내 AI로 읽는 데 동의해요.
            <span className="mt-1 block text-sm">Room For는 그림을 저장하지 않지만, Google은 일정 기간 보관할 수 있어요. 주소와 이름은 가리고 올려 주세요.</span>
          </span>
        </label>
        {hasHome && <p className="text-sm">새로 만들면 지금 있는 집과 고친 내용은 지워져요.</p>}
        {!isReading && <button type="submit" className="min-h-12 rounded-lg bg-accent px-5 text-lg font-bold text-surface disabled:cursor-default">3D 집 만들기</button>}
      </fieldset>
      {isReading && (
        <div className="flex items-center justify-between gap-3 rounded-lg bg-surface-muted p-3">
          <p role="status">도면을 읽고 있어요. 몇 분 걸릴 수 있으니 이 화면을 닫지 마세요.</p>
          <button type="button" onClick={() => request.abort()} className="min-h-11 shrink-0 rounded-lg border-2 border-accent bg-surface px-4 font-bold">그만두기</button>
        </div>
      )}
      <p ref={errorRef} role="alert" tabIndex={-1} className="font-bold empty:hidden">{error}</p>
    </form>
  );
}

import Link from "next/link";
import { useId, useState } from "react";
import {
  DEPTH_RANGE, fitOpenings, getAreaSqm, getDoorRange, getWindowRange, getWindowWidthRange, hasValidOutline, MIN_AREA_SQM, type Range, type RoomSizeCm, WIDTH_RANGE,
} from "@/domain/custom-room/size-query";

type RoomSizeFormProps = {
  size: RoomSizeCm;
  onChange: (size: RoomSizeCm) => void;
  status: "arranging" | "ready" | "failed";
  isLinkRejected: boolean;
  missingNames: readonly string[];
  exampleHref: string;
};

const STATUS_TEXT = { arranging: "가구를 다시 놓고 있어요", ready: "", failed: "가구를 놓지 못했어요. 크기를 조금 바꿔 보세요" } as const;

export function RoomSizeForm({ size, onChange, status, isLinkRejected, missingNames, exampleHref }: RoomSizeFormProps) {
  // 지우고 다시 쓰는 동안의 미완성 값은 방에 반영하지 않고 입력 칸에만 둔다
  const [draft, setDraft] = useState({ width: String(size.width), depth: String(size.depth) });
  const errorId = useId();
  const error = getOutlineError(draft);

  const handleOutline = (next: typeof draft): void => {
    setDraft(next);
    if (!getOutlineError(next)) onChange(fitOpenings({ ...size, width: Number(next.width), depth: Number(next.depth) }));
  };
  const update = (change: Partial<RoomSizeCm>): void => onChange(fitOpenings({ ...size, ...change }));

  return (
    <form aria-label="내 방 크기" onSubmit={(event) => event.preventDefault()} className="mb-8 lg:px-4 xl:px-2">
      {isLinkRejected && <p role="alert" className="mb-4 rounded-lg bg-surface-muted p-3">주소에 적힌 크기로는 방을 만들 수 없어 기본 크기로 열었어요.</p>}
      <div className="grid grid-cols-2 gap-3">
        {([["width", "가로", WIDTH_RANGE], ["depth", "세로", DEPTH_RANGE]] as const).map(([name, label, [min, max]]) => (
          <label key={name} className="font-bold">
            {label} (cm)
            <input
              type="number"
              inputMode="numeric"
              min={min}
              max={max}
              value={draft[name]}
              onChange={(event) => handleOutline({ ...draft, [name]: event.target.value })}
              aria-invalid={error !== null}
              aria-describedby={errorId}
              className="mt-1 block min-h-12 w-full rounded-lg border-2 border-accent bg-surface px-3 text-lg"
            />
          </label>
        ))}
      </div>
      <p id={errorId} role="status" className="mt-2 min-h-6 text-sm">{error ?? `면적 ${getAreaSqm(size).toFixed(1)} m². 벽 가운데를 기준으로 잰 길이예요.`}</p>

      <fieldset className="mt-3">
        <legend className="font-bold">현관문이 있는 벽 (도면 기준)</legend>
        <div className="mt-1 grid grid-cols-2 gap-3">
          {([["east", "오른쪽"], ["south", "아래쪽"]] as const).map(([wall, label]) => (
            <label key={wall} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-lg border-2 border-accent px-3 font-bold">
              <input type="radio" name="door-wall" checked={size.doorWall === wall} onChange={() => update({ doorWall: wall })} className="size-5 accent-accent" />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      <Slider label={size.doorWall === "east" ? "욕실 벽에서 현관문까지" : "왼쪽 벽에서 현관문까지"} value={size.doorAt} range={getDoorRange(size)} onChange={(doorAt) => update({ doorAt })} />
      <Slider label="창문 너비" value={size.windowWidth} range={getWindowWidthRange(size)} onChange={(windowWidth) => update({ windowWidth })} />
      <Slider label="위쪽 벽에서 창문까지" value={size.windowAt} range={getWindowRange(size)} onChange={(windowAt) => update({ windowAt })} />

      <p role="status" className="mt-3 min-h-6 font-bold">{STATUS_TEXT[status]}</p>
      {missingNames.length > 0 && <p className="mt-1">자리가 모자라 뺀 가구: {missingNames.join(", ")}</p>}
      <p className="mt-2 text-sm">직사각형 원룸만 만들 수 있어요. 창문은 왼쪽 벽, 욕실은 오른쪽 위, 주방은 그 옆에 놓여요.</p>
      <Link href={exampleHref} className="inline-flex min-h-11 items-center underline underline-offset-4">6평 원룸 예시 보기</Link>
    </form>
  );
}

function getOutlineError(draft: { width: string; depth: string }): string | null {
  const outline = { width: Number(draft.width), depth: Number(draft.depth) };
  if (hasValidOutline(outline)) return null;
  const isOutside = (value: number, [min, max]: Range): boolean => !Number.isInteger(value) || value < min || value > max;
  if (isOutside(outline.width, WIDTH_RANGE)) return `가로는 ${WIDTH_RANGE.join("~")} cm 사이의 정수로 적어 주세요.`;
  if (isOutside(outline.depth, DEPTH_RANGE)) return `세로는 ${DEPTH_RANGE.join("~")} cm 사이의 정수로 적어 주세요.`;
  return `가구가 들어가려면 ${MIN_AREA_SQM} m² 이상이어야 해요. 지금은 ${getAreaSqm(outline).toFixed(1)} m²예요.`;
}

function Slider({ label, value, range: [min, max], onChange }: { label: string; value: number; range: Range; onChange: (value: number) => void }) {
  return (
    <label className="mt-3 block">
      <span className="flex justify-between gap-3"><span className="font-bold">{label}</span><span>{value} cm</span></span>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        aria-valuetext={`${value} cm`}
        onChange={(event) => onChange(Number(event.target.value))}
        className="block h-11 w-full cursor-pointer touch-pan-y accent-accent"
      />
    </label>
  );
}

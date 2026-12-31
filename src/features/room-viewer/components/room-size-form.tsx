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
  // 도면에 보이는 방향으로 부른다
  const [windowSide, bathSide] = size.isMirrored ? ["오른쪽", "왼쪽"] : ["왼쪽", "오른쪽"];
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

      <Choice
        legend="창문이 있는 벽 (도면 기준)"
        name="window-side"
        options={[{ label: "왼쪽", isSelected: !size.isMirrored, onSelect: () => update({ isMirrored: false }) }, { label: "오른쪽", isSelected: size.isMirrored, onSelect: () => update({ isMirrored: true }) }]}
      />
      <Choice
        legend="현관문이 있는 벽 (도면 기준)"
        name="door-wall"
        options={[{ label: bathSide, isSelected: size.doorWall === "east", onSelect: () => update({ doorWall: "east" }) }, { label: "아래쪽", isSelected: size.doorWall === "south", onSelect: () => update({ doorWall: "south" }) }]}
      />

      <Slider label={size.doorWall === "east" ? "욕실 벽에서 현관문까지" : `${windowSide} 벽에서 현관문까지`} isReversed={size.isMirrored && size.doorWall === "south"} value={size.doorAt} range={getDoorRange(size)} onChange={(doorAt) => update({ doorAt })} />
      <Slider label="창문 너비" value={size.windowWidth} range={getWindowWidthRange(size)} onChange={(windowWidth) => update({ windowWidth })} />
      <Slider label="위쪽 벽에서 창문까지" value={size.windowAt} range={getWindowRange(size)} onChange={(windowAt) => update({ windowAt })} />

      <p role="status" className="mt-3 min-h-6 font-bold">{STATUS_TEXT[status]}</p>
      {missingNames.length > 0 && <p className="mt-1">자리가 모자라 뺀 가구: {missingNames.join(", ")}</p>}
      <p className="mt-2 text-sm">직사각형 원룸만 만들 수 있어요. 욕실은 창문 반대편인 {bathSide} 위, 주방은 그 옆에 놓여요.</p>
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

type ChoiceProps = { legend: string; name: string; options: readonly { label: string; isSelected: boolean; onSelect: () => void }[] };

function Choice({ legend, name, options }: ChoiceProps) {
  return (
    <fieldset className="mt-3">
      <legend className="font-bold">{legend}</legend>
      <div className="mt-1 grid grid-cols-2 gap-3">
        {options.map(({ label, isSelected, onSelect }) => (
          <label key={label} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-lg border-2 border-accent px-3 font-bold">
            <input type="radio" name={name} checked={isSelected} onChange={onSelect} className="size-5 accent-accent" />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** isReversed는 손잡이가 도면의 문과 같은 방향으로 움직이게 한다 */
function Slider({ label, value, range: [min, max], isReversed = false, onChange }: { label: string; value: number; range: Range; isReversed?: boolean; onChange: (value: number) => void }) {
  return (
    <label className="mt-3 block">
      <span className="flex justify-between gap-3"><span className="font-bold">{label}</span><span>{value} cm</span></span>
      <input
        type="range"
        dir={isReversed ? "rtl" : "ltr"}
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

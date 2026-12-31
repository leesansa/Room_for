import { type KeyboardEvent, type PointerEvent, type ReactNode, useRef, useState } from "react";
import { type DraftWall, splitWalls } from "@/domain/home/build-home";
import {
  addOpening, type DraftOpening, getOpeningWidth, isAlongX, moveOpening, moveWall, type OpeningType, removeOpening, resizeOpening,
} from "@/domain/home/edit-home";
import type { RoomSize } from "@/domain/home/room-size";
import type { Floorplan } from "@/domain/schema/floorplan";
import type { HomeDraft } from "@/domain/schema/home-draft";
import { CommitInput } from "./commit-input";
import { FloorplanSvg } from "./floorplan-svg";

const STEP_CM = 5;
const TYPE_NAMES: Record<OpeningType, string> = { door: "문", window: "창문", passage: "통로" };
const OPENING_TYPES = ["door", "window", "passage"] as const;
const BUTTON_CLASS = "min-h-11 rounded-lg border-2 border-accent bg-surface px-3 font-bold transition-colors hover:bg-surface-muted disabled:cursor-default disabled:opacity-40";

type HomePlanEditorProps = {
  /** 1단위가 1 cm인 초안. 도면 SVG의 단위와 같아 좌표를 그대로 쓴다 */
  draft: HomeDraft;
  floorplan: Floorplan;
  rooms: readonly RoomSize[];
  /** 끄는 동안의 모습. null이면 끌기 전으로 돌아간다 */
  onPreview: (draft: HomeDraft | null) => void;
  onCommit: (draft: HomeDraft) => void;
  children: ReactNode;
};

type Drag = { id: string; isWall: boolean; start: number; isAlongScreenX: boolean; cmPerPx: number; from: HomeDraft; latest: HomeDraft; lastDelta: number };

export function HomePlanEditor({ draft, floorplan, rooms, onPreview, onCommit, children }: HomePlanEditorProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const drag = useRef<Drag | null>(null);
  const walls = splitWalls(draft);
  const wall = walls.find(({ id }) => id === selectedId);
  const opening = draft.openings.find(({ id }) => id === selectedId);

  const nameOf = (roomId: string): string => draft.rooms.find(({ id }) => id === roomId)?.name ?? roomId;
  const describeWall = ({ roomIds: [first = "", second] }: DraftWall): string =>
    (second ? `${nameOf(first)}, ${nameOf(second)} 사이 벽` : `${nameOf(first)} 바깥벽`);

  const select = (id: string): void => {
    setSelectedId(id);
    setMessage("");
  };
  const commit = (next: HomeDraft): void => {
    // 벽끼리 줄이 맞아 합쳐지면 벽 번호가 바뀌어 다른 벽이 선택된다
    if (splitWalls(next).length !== walls.length && wall) setSelectedId(null);
    setMessage(next === draft ? "더 움직일 수 없어요. 다른 벽이나 문, 창문에 막혀 있어요." : "");
    onCommit(next);
  };
  const move = (id: string, isWall: boolean, delta: number): void => commit(isWall ? moveWall(draft, id, delta) : moveOpening(draft, id, delta));

  const handlePointerDown = (event: PointerEvent<SVGGElement>): void => {
    if (!event.isPrimary || event.button !== 0 || !(event.target instanceof SVGLineElement)) return;
    const { id } = event.target.dataset;
    const line = walls.find((candidate) => candidate.id === id) ?? draft.openings.find((candidate) => candidate.id === id);
    const pxPerCm = event.currentTarget.getScreenCTM()?.a;
    if (!id || !line || !pxPerCm) return;
    const isWall = "roomIds" in line;
    // 벽은 자기 방향의 직각으로, 문과 창문은 벽을 따라 움직인다
    const isAlongScreenX = isAlongX(line) !== isWall;
    drag.current = { id, isWall, isAlongScreenX, start: isAlongScreenX ? event.clientX : event.clientY, cmPerPx: 1 / pxPerCm, from: draft, latest: draft, lastDelta: 0 };
    // 줄이 맞아 벽이 사라져도 끌기가 끊기지 않도록 묶음이 포인터를 잡는다
    event.currentTarget.setPointerCapture(event.pointerId);
    select(id);
  };
  const handlePointerMove = (event: PointerEvent<SVGGElement>): void => {
    const { current } = drag;
    if (!current) return;
    const delta = Math.round(((current.isAlongScreenX ? event.clientX : event.clientY) - current.start) * current.cmPerPx);
    if (delta === current.lastDelta) return;
    current.lastDelta = delta;
    current.latest = (current.isWall ? moveWall : moveOpening)(current.from, current.id, delta);
    onPreview(current.latest);
  };
  const handlePointerUp = (): void => {
    const { current } = drag;
    if (!current) return;
    drag.current = null;
    onPreview(null);
    if (current.lastDelta === 0) return;
    if (splitWalls(current.latest).length !== splitWalls(current.from).length && current.isWall) setSelectedId(null);
    setMessage(current.latest === current.from ? "더 움직일 수 없어요. 다른 벽이나 문, 창문에 막혀 있어요." : "");
    onCommit(current.latest);
  };
  const handlePointerCancel = (): void => {
    drag.current = null;
    onPreview(null);
  };

  const renderLine = (line: DraftWall | DraftOpening, label: string) => {
    const isWall = "roomIds" in line;
    const [back, forward] = isAlongX(line) !== isWall ? ["ArrowLeft", "ArrowRight"] : ["ArrowUp", "ArrowDown"];
    const isSelected = line.id === selectedId;
    const ends = { x1: line.from[0], y1: line.from[1], x2: line.to[0], y2: line.to[1] };
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Enter" || event.key === " ") select(line.id);
      else if (event.key === back || event.key === forward) {
        select(line.id);
        move(line.id, isWall, event.key === forward ? STEP_CM : -STEP_CM);
      } else return;
      event.preventDefault();
    };
    return (
      <g key={line.id}>
        {(isSelected || !isWall) && <line {...ends} stroke="var(--color-highlight)" strokeWidth={isWall ? 18 : 10} opacity={isSelected ? 1 : 0.45} pointerEvents="none" />}
        <line
          {...ends}
          data-id={line.id}
          role="button"
          tabIndex={0}
          aria-label={label}
          aria-pressed={isSelected}
          onKeyDown={handleKeyDown}
          stroke="transparent"
          strokeWidth={24}
          vectorEffect="non-scaling-stroke"
          pointerEvents="stroke"
          className={`touch-none ${back === "ArrowLeft" ? "cursor-ew-resize" : "cursor-ns-resize"}`}
        />
      </g>
    );
  };

  const selected = opening ?? wall;
  const isMovingAlongX = selected && isAlongX(selected) !== (selected === wall);
  const handleAdd = (type: OpeningType): void => {
    const added = wall && addOpening(draft, wall.id, type);
    if (!added) return setMessage(`이 벽에는 ${TYPE_NAMES[type]} 자리가 없어요.`);
    onCommit(added.draft);
    select(added.id);
  };

  return (
    <section aria-label="벽과 문 고치기">
      <FloorplanSvg floorplan={floorplan} items={[]} clearances={[]} selectedItemId={null} roomLabels={rooms} label="고칠 수 있는 도면" className="mx-auto block w-full max-w-xl lg:max-w-none">
        <g onPointerDown={handlePointerDown} onPointerMove={handlePointerMove} onPointerUp={handlePointerUp} onPointerCancel={handlePointerCancel}>
          {walls.map((line) => renderLine(line, describeWall(line)))}
          {draft.openings.map((line) => renderLine(line, TYPE_NAMES[line.type]))}
        </g>
      </FloorplanSvg>
      <div className="mt-3 rounded-lg bg-surface-muted p-3">
        {!selected && <p>벽이나 문, 창문을 눌러 고르고 끌어서 옮겨 보세요.</p>}
        {selected && (
          <>
            <p className="font-bold">{wall ? describeWall(wall) : opening && TYPE_NAMES[opening.type]}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {([-STEP_CM, STEP_CM] as const).map((step) => (
                <button key={step} type="button" onClick={() => move(selected.id, selected === wall, step)} className={BUTTON_CLASS}>
                  {isMovingAlongX ? (step < 0 ? "왼쪽으로" : "오른쪽으로") : (step < 0 ? "위로" : "아래로")} {STEP_CM} cm
                </button>
              ))}
              {wall && OPENING_TYPES.map((type) => <button key={type} type="button" onClick={() => handleAdd(type)} className={BUTTON_CLASS}>{TYPE_NAMES[type]} 더하기</button>)}
              {opening && (
                <>
                  <label className="flex items-center gap-2 font-bold">
                    너비 (cm)
                    <CommitInput
                      inputMode="numeric"
                      value={String(Math.round(getOpeningWidth(opening)))}
                      onCommit={(text) => {
                        const next = resizeOpening(draft, opening.id, Number(text));
                        setMessage(next ? "" : "그 너비로는 이 벽에 들어가지 않아요.");
                        if (next) onCommit(next);
                        return next !== null;
                      }}
                      className="w-20"
                    />
                  </label>
                  <button type="button" onClick={() => { onCommit(removeOpening(draft, opening.id)); setSelectedId(null); }} className={BUTTON_CLASS}>{TYPE_NAMES[opening.type]} 빼기</button>
                </>
              )}
            </div>
          </>
        )}
        <p role="status" className="mt-1 text-sm font-bold empty:hidden">{message}</p>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">{children}</div>
    </section>
  );
}

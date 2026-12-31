import type { Preset } from "@/domain/schema/preset";
import { CatIcon, CheckIcon, CupIcon, LaptopIcon } from "@/ui/icons";

const PRESET_ICONS = { laptop: LaptopIcon, cat: CatIcon, cup: CupIcon } as const;

type PresetSwitcherProps = { presets: readonly Preset[]; selectedId: string; onSelect: (presetId: string) => void };

/** 네이티브 라디오라서 방향키 이동과 선택 안내를 브라우저가 처리한다 */
export function PresetSwitcher({ presets, selectedId, onSelect }: PresetSwitcherProps) {
  return (
    <fieldset className="grid grid-cols-3 gap-2 xl:gap-4">
      <legend className="sr-only">누구를 위한 방인가요?</legend>
      {presets.map((preset) => {
        const Icon = preset.id === selectedId ? CheckIcon : PRESET_ICONS[preset.icon];
        return (
          <label key={preset.id} className="relative cursor-pointer">
            <input
              type="radio"
              name="preset"
              value={preset.id}
              checked={preset.id === selectedId}
              onChange={() => onSelect(preset.id)}
              className="peer absolute inset-0 size-full cursor-pointer opacity-0"
            />
            <span className="flex min-h-12 items-center justify-center gap-1.5 rounded-lg bg-surface-muted px-2 text-[0.9375rem] font-bold whitespace-nowrap text-ink transition-colors peer-checked:bg-accent peer-checked:text-surface peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent peer-[:not(:checked):hover]:bg-line/60 lg:min-h-14 lg:px-3 lg:text-lg xl:min-w-44 xl:gap-3 xl:px-5">
              <Icon className="size-5 shrink-0 lg:size-7" />
              {preset.title}
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}

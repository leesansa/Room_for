import type { ComponentProps } from "react";

type CommitInputProps = Omit<ComponentProps<"input">, "value" | "defaultValue" | "onBlur" | "onKeyDown"> & {
  value: string;
  /** 받아들일 수 없는 값이면 false를 돌려준다. 칸은 원래 값으로 돌아간다 */
  onCommit: (text: string) => boolean;
};

/** 쓰는 동안의 미완성 값은 반영하지 않고, 칸을 벗어나거나 Enter를 누를 때만 알린다 */
export function CommitInput({ value, onCommit, className = "", ...props }: CommitInputProps) {
  return (
    <input
      {...props}
      key={value}
      defaultValue={value}
      onBlur={({ target }) => {
        const text = target.value.trim();
        if (text !== value && !(text && onCommit(text))) target.value = value;
      }}
      onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
      className={`min-h-11 rounded-lg border-2 border-accent bg-surface px-2 font-bold text-ink ${className}`}
    />
  );
}

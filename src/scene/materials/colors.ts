import type { PartColor } from "../furniture/parts";

/** 강조색은 프리셋 팔레트에서 온다 */
export const PART_COLORS: Record<Exclude<PartColor, "accent">, string> = {
  wood: "#dba566",
  woodDark: "#8a5a34",
  white: "#f7f3ec",
  cream: "#efe4d3",
  paper: "#fbf6ea",
  steel: "#a9a8a4",
  dark: "#3a3b40",
  screen: "#b4c6da",
  leaf: "#6f9440",
  leafDark: "#4c7434",
  pot: "#ddd3c6",
  rattan: "#d3ab72",
  fur: "#d8934e",
  glow: "#ffe2a6",
};

export const WALL_TOP_COLOR = "#8d8580";
export const HOME_WALL_COLOR = "#f3ebdf";
export const SLAB_COLOR = "#c9bbad";
export const SELECTION_COLOR = "#14253d";

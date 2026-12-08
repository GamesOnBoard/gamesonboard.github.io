import type { Preset, SwitchInfo } from "../../core/game";

/** Rule switches for Fox and Geese. Every switch is player-facing. */
export interface FoxGeeseOptions {
  /** 17 geese instead of 13. */
  seventeen: boolean;
  /** The board's diagonal lines are drawn, so pieces may also move and jump diagonally along them. */
  diagonals: boolean;
  /** The fox must jump when it can. */
  forcedJump: boolean;
}

export const CLASSIC: FoxGeeseOptions = { seventeen: false, diagonals: true, forcedJump: false };
export const SEVENTEEN: FoxGeeseOptions = { seventeen: true, diagonals: true, forcedJump: false };
export const STRAIGHT: FoxGeeseOptions = { seventeen: false, diagonals: false, forcedJump: false };

export const PRESETS: Preset<FoxGeeseOptions>[] = [
  {
    id: "classic",
    name: "13 geese, diagonal lines",
    description: "Thirteen geese try to trap one fox on the cross-shaped board. Moves and jumps follow the drawn lines, diagonals included.",
    options: CLASSIC,
  },
  {
    id: "seventeen",
    name: "17 geese",
    description: "Four more geese make the fox's job much harder. The fox must capture nine to win.",
    options: SEVENTEEN,
  },
  {
    id: "straight",
    name: "Straight lines only",
    description: "Thirteen geese on a board without diagonal lines, so every move and jump is along a row or column.",
    options: STRAIGHT,
  },
];

export const SWITCHES: SwitchInfo<FoxGeeseOptions>[] = [
  { key: "seventeen", label: "17 geese", changes: "Start with 17 geese instead of 13.", ruleIds: ["setup", "win"] },
  { key: "diagonals", label: "Diagonal lines", changes: "Pieces may also move and jump along the diagonal lines.", ruleIds: ["board"] },
  { key: "forcedJump", label: "Fox must jump", changes: "The fox must capture when it can.", ruleIds: ["jump"] },
];

export function presetById(id: string): Preset<FoxGeeseOptions> {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown preset: ${id}`);
  return p;
}

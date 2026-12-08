import type { Preset, SwitchInfo } from "../../core/game";

/** Rule switches for Hex. Every switch is player-facing. */
export interface HexOptions {
  /** A 9x9 board instead of the standard 11x11. */
  small: boolean;
  /**
   * The swap rule: after Red's first stone, Blue may take it over instead of
   * placing a stone, so Red has no reason to open with the strongest cell.
   */
  swap: boolean;
}

export const STANDARD: HexOptions = { small: false, swap: true };
export const SMALL: HexOptions = { small: true, swap: true };
export const NO_SWAP: HexOptions = { small: false, swap: false };

export const PRESETS: Preset<HexOptions>[] = [
  {
    id: "standard",
    name: "Hex (11x11, swap rule)",
    description:
      "The usual tournament game: an 11x11 rhombus of hexagons. Red joins top and bottom, Blue joins left and right. After Red's first stone, Blue may swap and take it over.",
    options: STANDARD,
  },
  {
    id: "small",
    name: "Small board (9x9)",
    description: "The same game on a 9x9 board. Shorter games, and the patterns are easier to see.",
    options: SMALL,
  },
  {
    id: "noswap",
    name: "No swap rule",
    description: "Red's first stone stands. Without the swap, the first player has a large edge, which is why the swap rule exists.",
    options: NO_SWAP,
  },
];

export const SWITCHES: SwitchInfo<HexOptions>[] = [
  { key: "small", label: "9x9 board", changes: "Play on 9 by 9 cells instead of 11 by 11.", ruleIds: ["setup"] },
  { key: "swap", label: "Swap rule", changes: "After Red's first stone, Blue may take it over instead of placing a stone.", ruleIds: ["swap"] },
];

export function presetById(id: string): Preset<HexOptions> {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown hex preset: ${id}`);
  return p;
}

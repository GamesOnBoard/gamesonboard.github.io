import type { Preset, SwitchInfo } from "../../core/game";

/** Rule switches for Four in a Row. Every switch is player-facing. */
export interface FourRowOptions {
  /** A wider, taller grid: 9 columns by 7 rows instead of 7 by 6. */
  large: boolean;
  /**
   * Instead of dropping a disc, a player may pull one of their own discs out
   * of the bottom row; the discs above it drop down one place.
   */
  pop: boolean;
}

export const STANDARD: FourRowOptions = { large: false, pop: false };
export const LARGE: FourRowOptions = { large: true, pop: false };
export const POP: FourRowOptions = { large: false, pop: true };

export const PRESETS: Preset<FourRowOptions>[] = [
  {
    id: "standard",
    name: "Four in a Row (standard)",
    description:
      "7 columns, 6 rows. Drop a disc into a column and it falls to the lowest free space. The first to line up four, across, up or diagonally, wins.",
    options: STANDARD,
  },
  {
    id: "large",
    name: "Large grid (9x7)",
    description: "The same game on a 9-column, 7-row grid. More room means longer games and more places to set up threats.",
    options: LARGE,
  },
  {
    id: "pop",
    name: "Pull from the bottom",
    description:
      "On your turn you may pull one of your own discs out of the bottom row instead of dropping one. Everything above slides down, which can make or break lines.",
    options: POP,
  },
];

export const SWITCHES: SwitchInfo<FourRowOptions>[] = [
  { key: "large", label: "9x7 grid", changes: "Play on 9 columns and 7 rows instead of 7 by 6.", ruleIds: ["setup"] },
  { key: "pop", label: "Pull from the bottom", changes: "A turn may pull your own disc from the bottom row instead of dropping one.", ruleIds: ["pop", "win"] },
];

export function presetById(id: string): Preset<FourRowOptions> {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown four in a row preset: ${id}`);
  return p;
}

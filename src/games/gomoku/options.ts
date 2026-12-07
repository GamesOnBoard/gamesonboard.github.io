import type { Preset, SwitchInfo } from "../../core/game";

/** Rule switches for Gomoku. Every switch is player-facing. */
export interface GomokuOptions {
  /** A 19x19 board (a Go board) instead of 15x15. */
  big: boolean;
  /** Only exactly five in a row wins; six or more ("overline") does not. */
  exactFive: boolean;
}

export const FREESTYLE: GomokuOptions = { big: false, exactFive: false };
export const STANDARD: GomokuOptions = { big: false, exactFive: true };
export const BIG: GomokuOptions = { big: true, exactFive: false };

export const PRESETS: Preset<GomokuOptions>[] = [
  {
    id: "freestyle",
    name: "Freestyle (15x15)",
    description:
      "Take turns placing a stone on any empty point. The first to make an unbroken line of five or more, across, up or diagonally, wins.",
    options: FREESTYLE,
  },
  {
    id: "exact",
    name: "Exactly five",
    description: "Only a line of exactly five wins. Six or more in a row does not count, so you cannot simply extend an overlong line.",
    options: STANDARD,
  },
  {
    id: "big",
    name: "19x19 board",
    description: "Freestyle rules on a full Go board. More room at the edges, but the fight still happens in the middle.",
    options: BIG,
  },
];

export const SWITCHES: SwitchInfo<GomokuOptions>[] = [
  { key: "big", label: "19x19 board", changes: "Play on a 19x19 board instead of 15x15.", ruleIds: ["setup"] },
  { key: "exactFive", label: "Exactly five", changes: "Six or more stones in a row does not win.", ruleIds: ["win"] },
];

export function presetById(id: string): Preset<GomokuOptions> {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown gomoku preset: ${id}`);
  return p;
}

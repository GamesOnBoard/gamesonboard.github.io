import type { Preset, SwitchInfo } from "../../core/game";

/** Rule switches for the mancala family. Every switch is player-facing. */
export interface MancalaOptions {
  /** Oware (abapa) rules: no stores in the loop, capture 2s and 3s on the far side. Off = Kalah. */
  oware: boolean;
  /** Seeds in each pit at the start. Set by the preset. */
  seeds: number;
  /** Kalah: ending your sowing in your own store earns another turn. */
  extraTurn: boolean;
  /** Kalah: ending in your own empty pit captures even when the pit opposite is empty. */
  emptyCapture: boolean;
}

export const KALAH: MancalaOptions = { oware: false, seeds: 4, extraTurn: true, emptyCapture: false };
export const OWARE: MancalaOptions = { oware: true, seeds: 4, extraTurn: false, emptyCapture: false };
export const QUICK: MancalaOptions = { ...KALAH, seeds: 3 };

export const PRESETS: Preset<MancalaOptions>[] = [
  {
    id: "kalah",
    name: "Kalah (standard)",
    description:
      "Two rows of six pits, four seeds in each, and a store at each end. Scoop up a pit and sow its seeds one by one around the board. End in your store to go again; end in your own empty pit to capture.",
    options: KALAH,
  },
  {
    id: "oware",
    name: "Oware",
    description:
      "The West African classic. No seeds go into the stores while sowing; you capture by ending on your opponent's side where a pit now holds 2 or 3. You must leave your opponent something to play. First to 25 seeds wins.",
    options: OWARE,
  },
  {
    id: "quick",
    name: "Quick Kalah (3 seeds)",
    description: "Kalah with three seeds per pit. A short game that shows the extra-turn and capture ideas quickly.",
    options: QUICK,
  },
];

export const SWITCHES: SwitchInfo<MancalaOptions>[] = [
  { key: "oware", label: "Oware rules", changes: "Switch from Kalah to Oware: different sowing, captures and ending.", ruleIds: ["setup", "sow", "capture", "end"] },
  { key: "extraTurn", label: "Extra turn in your store", changes: "Kalah only: ending in your own store means you sow again.", ruleIds: ["extra"] },
  { key: "emptyCapture", label: "Capture against an empty pit", changes: "Kalah only: ending in your own empty pit always captures, even if the pit opposite is empty.", ruleIds: ["capture"] },
];

export function presetById(id: string): Preset<MancalaOptions> {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown mancala preset: ${id}`);
  return p;
}

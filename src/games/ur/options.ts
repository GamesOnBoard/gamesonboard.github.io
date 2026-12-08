import type { Preset, SwitchInfo } from "../../core/game";

/** Rule switches for the Royal Game of Ur. Every switch is player-facing. */
export interface UrOptions {
  /** Five pieces each instead of seven, for a shorter race. */
  fivePieces: boolean;
  /** The middle rosette protects the piece standing on it from capture. */
  safeRosette: boolean;
  /** A piece needs the exact number to leave the board. */
  exactExit: boolean;
}

export const FINKEL: UrOptions = { fivePieces: false, safeRosette: true, exactExit: true };
export const QUICK: UrOptions = { fivePieces: true, safeRosette: true, exactExit: true };
export const OPEN: UrOptions = { fivePieces: false, safeRosette: false, exactExit: false };

export const PRESETS: Preset<UrOptions>[] = [
  {
    id: "standard",
    name: "Royal Game of Ur (common modern rules)",
    description:
      "Seven pieces each, four two-sided dice, and a route of fourteen squares. Landing on a rosette gives another roll, and the middle rosette is a safe square. This is the version most people play today, based on Irving Finkel's reading of an ancient tablet.",
    options: FINKEL,
  },
  {
    id: "quick",
    name: "Quick race (5 pieces)",
    description: "The same rules with five pieces each. Games are about a third shorter.",
    options: QUICK,
  },
  {
    id: "open",
    name: "No safe square",
    description: "The middle rosette still gives another roll but no longer protects. Pieces may also leave the board with any roll big enough.",
    options: OPEN,
  },
];

export const SWITCHES: SwitchInfo<UrOptions>[] = [
  { key: "fivePieces", label: "5 pieces each", changes: "Each player races five pieces instead of seven.", ruleIds: ["setup"] },
  { key: "safeRosette", label: "Safe middle rosette", changes: "A piece on the middle rosette cannot be captured.", ruleIds: ["rosette", "capture"] },
  { key: "exactExit", label: "Exact roll to leave", changes: "A piece needs the exact number to leave the board.", ruleIds: ["exit"] },
];

export function presetById(id: string): Preset<UrOptions> {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown Ur preset: ${id}`);
  return p;
}

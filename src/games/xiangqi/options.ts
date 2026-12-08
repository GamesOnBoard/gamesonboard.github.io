import type { Preset, SwitchInfo } from "../../core/game";

/** Rule switches for Xiangqi. Every switch is player-facing. */
export interface XiangqiOptions {
  /** Teaching start without the two cannons, for a simpler first game. */
  noCannons: boolean;
  /** A side with no legal move draws instead of losing (as in Western chess). */
  stalemateDraw: boolean;
}

export const STANDARD: XiangqiOptions = { noCannons: false, stalemateDraw: false };
export const NO_CANNONS: XiangqiOptions = { noCannons: true, stalemateDraw: false };
export const STALEMATE: XiangqiOptions = { noCannons: false, stalemateDraw: true };

export const PRESETS: Preset<XiangqiOptions>[] = [
  {
    id: "standard",
    name: "Xiangqi (Chinese chess)",
    description:
      "The standard game on a 9 by 10 board with a river and two palaces. Checkmate the opposing general. A side left with no legal move loses.",
    options: STANDARD,
  },
  {
    id: "nocannons",
    name: "Learning game: no cannons",
    description: "A teaching start without the cannons, the hardest piece for newcomers. Every other rule is the same.",
    options: NO_CANNONS,
  },
  {
    id: "stalemate",
    name: "Stalemate is a draw",
    description: "Standard Xiangqi, except that a side with no legal move draws, as in Western chess.",
    options: STALEMATE,
  },
];

export const SWITCHES: SwitchInfo<XiangqiOptions>[] = [
  { key: "noCannons", label: "No cannons", changes: "Start without the two cannons on each side.", ruleIds: ["setup"] },
  { key: "stalemateDraw", label: "Stalemate draws", changes: "A side with no legal move draws instead of losing.", ruleIds: ["win"] },
];

export function presetById(id: string): Preset<XiangqiOptions> {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown xiangqi preset: ${id}`);
  return p;
}

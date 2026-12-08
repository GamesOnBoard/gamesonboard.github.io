import type { Preset, SwitchInfo } from "../../core/game";

/** Rule switches for Shogi. Every switch is player-facing. */
export interface ShogiOptions {
  /** Traditional handicap: the stronger player (Gote) plays without the rook and moves first. */
  rookHandicap: boolean;
  /** Traditional handicap: Gote plays without the bishop and moves first. */
  bishopHandicap: boolean;
}

export const STANDARD: ShogiOptions = { rookHandicap: false, bishopHandicap: false };
export const ROOK: ShogiOptions = { rookHandicap: true, bishopHandicap: false };
export const TWO: ShogiOptions = { rookHandicap: true, bishopHandicap: true };

export const PRESETS: Preset<ShogiOptions>[] = [
  {
    id: "standard",
    name: "Shogi (Japanese chess)",
    description: "The standard game on a 9 by 9 board. Captured pieces change sides and can be dropped back into play. Checkmate the opposing king.",
    options: STANDARD,
  },
  {
    id: "rook",
    name: "Rook handicap",
    description: "A traditional handicap game: Gote, the stronger player, gives up the rook and moves first.",
    options: ROOK,
  },
  {
    id: "two",
    name: "Two-piece handicap",
    description: "Gote plays without both rook and bishop and moves first. A common teaching game.",
    options: TWO,
  },
];

export const SWITCHES: SwitchInfo<ShogiOptions>[] = [
  { key: "rookHandicap", label: "Gote gives up the rook", changes: "Gote starts without the rook and moves first.", ruleIds: ["setup"] },
  { key: "bishopHandicap", label: "Gote gives up the bishop", changes: "Gote starts without the bishop and moves first.", ruleIds: ["setup"] },
];

export function presetById(id: string): Preset<ShogiOptions> {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown shogi preset: ${id}`);
  return p;
}

import type { Preset, SwitchInfo } from "../../core/game";

/** Rule switches for the morris family. Every switch is player-facing. */
export interface MorrisOptions {
  /** Twelve men's morris: 12 pieces each and diagonal lines on the board. */
  twelve: boolean;
  /** A player down to 3 pieces may jump to any empty point. */
  flying: boolean;
  /** Pieces in a mill cannot be removed, unless every one of them is in a mill. */
  millsProtected: boolean;
  /**
   * Draw after this many turns in a row (both sides together) with no piece
   * removed, once all pieces are placed. Guess: 50.
   */
  drawAfterQuietPlies: number;
}

export const NINE: MorrisOptions = { twelve: false, flying: true, millsProtected: true, drawAfterQuietPlies: 50 };
export const TWELVE: MorrisOptions = { ...NINE, twelve: true };
export const STRICT: MorrisOptions = { ...NINE, flying: false };

export const PRESETS: Preset<MorrisOptions>[] = [
  {
    id: "nine",
    name: "Nine men's morris (standard)",
    description:
      "The classic: 9 pieces each on three nested squares. Place your pieces, then slide them; every line of three removes an enemy piece. With 3 pieces left you may jump anywhere.",
    options: NINE,
  },
  {
    id: "twelve",
    name: "Twelve men's morris",
    description:
      "12 pieces each, and the corners are joined by diagonal lines, so there are more ways to make a line of three. If the board fills up during placing, the game is a draw.",
    options: TWELVE,
  },
  {
    id: "strict",
    name: "No flying",
    description:
      "Standard rules, but pieces never jump: with 3 pieces left you still slide one step at a time. An older way to play that makes the endgame harder for the side behind.",
    options: STRICT,
  },
];

export const SWITCHES: SwitchInfo<MorrisOptions>[] = [
  {
    key: "twelve",
    label: "Twelve pieces and diagonals",
    changes: "12 pieces each, with diagonal lines joining the corners of the squares.",
    ruleIds: ["setup", "mill"],
  },
  {
    key: "flying",
    label: "Flying with 3 pieces",
    changes: "A player down to 3 pieces may move a piece to any empty point.",
    ruleIds: ["fly"],
  },
  {
    key: "millsProtected",
    label: "Pieces in a mill are safe",
    changes: "You cannot remove a piece that is part of a line of three, unless all of them are.",
    ruleIds: ["remove"],
  },
];

export function presetById(id: string): Preset<MorrisOptions> {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown morris preset: ${id}`);
  return p;
}

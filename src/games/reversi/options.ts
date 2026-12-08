import type { Preset, SwitchInfo } from "../../core/game";

/** Rule switches for Reversi. Every switch is player-facing. */
export interface ReversiOptions {
  /** A 6x6 board instead of 8x8: a shorter game with the same ideas. */
  small: boolean;
  /**
   * The 19th-century way to start: the board starts empty and the first four
   * discs go anywhere in the four centre squares, without flipping.
   */
  emptyStart: boolean;
}

export const STANDARD: ReversiOptions = { small: false, emptyStart: false };
export const SMALL: ReversiOptions = { small: true, emptyStart: false };
export const ORIGINAL: ReversiOptions = { small: false, emptyStart: true };

export const PRESETS: Preset<ReversiOptions>[] = [
  {
    id: "standard",
    name: "Reversi (standard)",
    description:
      "8x8 board, four discs crossed in the centre. Place a disc so it traps a line of your opponent's discs, and they all flip to your colour. Most discs at the end wins.",
    options: STANDARD,
  },
  {
    id: "small",
    name: "Small board (6x6)",
    description: "The same rules on a 6x6 board. Games are about half as long, which makes corners and edges easier to see.",
    options: SMALL,
  },
  {
    id: "original",
    name: "Empty centre",
    description:
      "The older way to begin: the board starts empty and the first four discs are placed anywhere in the centre four squares, so the opening shape is part of the game.",
    options: ORIGINAL,
  },
];

export const SWITCHES: SwitchInfo<ReversiOptions>[] = [
  { key: "small", label: "6x6 board", changes: "Play on a 6x6 board instead of 8x8.", ruleIds: ["setup"] },
  {
    key: "emptyStart",
    label: "Empty centre start",
    changes: "The board starts empty; the first four discs fill the centre squares.",
    ruleIds: ["setup", "opening"],
  },
];

export function presetById(id: string): Preset<ReversiOptions> {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown reversi preset: ${id}`);
  return p;
}

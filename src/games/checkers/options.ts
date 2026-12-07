import type { Preset, SwitchInfo } from "../../core/game";

/** Rule switches for the draughts family. Every switch is player-facing. */
export interface CheckersOptions {
  /** Squares per side: 8 (English) or 10 (International). */
  boardSize: 8 | 10;
  /** Kings move and capture any distance along a diagonal. */
  flyingKings: boolean;
  /** Men may capture backward as well as forward (they still move forward only). */
  menCaptureBackward: boolean;
  /** If any capture is available, the player must capture. */
  mandatoryCapture: boolean;
  /** Of the available captures, the player must take one that captures the most pieces. */
  longestCapture: boolean;
  /** Which side makes the first move: 0 = Dark, 1 = Light. */
  firstPlayer: 0 | 1;
  /**
   * Draw after this many moves in a row (by both sides together) with no
   * capture and no man moved. Guess: 80 half-moves, i.e. 40 moves each.
   */
  drawAfterQuietPlies: number;
}

export const ENGLISH: CheckersOptions = {
  boardSize: 8,
  flyingKings: false,
  menCaptureBackward: false,
  mandatoryCapture: true,
  longestCapture: false,
  firstPlayer: 0,
  drawAfterQuietPlies: 80,
};

export const INTERNATIONAL: CheckersOptions = {
  boardSize: 10,
  flyingKings: true,
  menCaptureBackward: true,
  mandatoryCapture: true,
  longestCapture: true,
  // International draughts: white (our Light) moves first.
  firstPlayer: 1,
  // Guess: same quiet-move limit; the official rule uses 25 king-only moves.
  drawAfterQuietPlies: 50,
};

export const CASUAL: CheckersOptions = {
  ...ENGLISH,
  mandatoryCapture: false,
};

export const PRESETS: Preset<CheckersOptions>[] = [
  {
    id: "english",
    name: "English draughts (standard)",
    description:
      "The usual Checkers in the UK and US: 8x8 board, captures are mandatory, men capture forward only, kings move one square.",
    options: ENGLISH,
  },
  {
    id: "international",
    name: "International draughts",
    description:
      "Played across Europe and Africa: 10x10 board, flying kings, men capture backward, and you must take the longest capture.",
    options: INTERNATIONAL,
  },
  {
    id: "casual",
    name: "Casual (captures optional)",
    description:
      "English rules, but you may decline a capture. A common house rule among new players.",
    options: CASUAL,
  },
];

export const SWITCHES: SwitchInfo<CheckersOptions>[] = [
  {
    key: "boardSize",
    label: "Board size",
    changes: "8x8 with 12 pieces each, or 10x10 with 20 pieces each.",
    ruleIds: ["setup"],
  },
  {
    key: "flyingKings",
    label: "Flying kings",
    changes: "Kings slide any distance along a diagonal and can capture from far away.",
    ruleIds: ["move.king", "capture.king"],
  },
  {
    key: "menCaptureBackward",
    label: "Men capture backward",
    changes: "Ordinary men may jump backward when capturing, though they still move forward.",
    ruleIds: ["capture.man"],
  },
  {
    key: "mandatoryCapture",
    label: "Captures are mandatory",
    changes: "If you can capture, you must. Turning this off lets players decline a jump.",
    ruleIds: ["capture.mandatory"],
  },
  {
    key: "longestCapture",
    label: "Take the longest capture",
    changes: "When several captures are possible, you must pick one that takes the most pieces.",
    ruleIds: ["capture.longest"],
  },
];

export function presetById(id: string): Preset<CheckersOptions> {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown checkers preset: ${id}`);
  return p;
}

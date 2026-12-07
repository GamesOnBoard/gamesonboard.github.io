import type { Preset, SwitchInfo } from "../../core/game";

/** Rule switches for backgammon. Every switch is player-facing. */
export interface BackgammonOptions {
  /** 15 checkers each in the usual layout, or a short game with 3 checkers each. */
  shortGame: boolean;
  /**
   * Standard rule: play both dice if you legally can (all four for doubles),
   * and if only one can be played, play the larger. Off: play as many as you like (at least one).
   */
  mustUseBothDice: boolean;
  /** A gammon wins 2 points and a backgammon 3. Off: every win is 1 point. */
  countGammons: boolean;
}

export const STANDARD: BackgammonOptions = { shortGame: false, mustUseBothDice: true, countGammons: true };
export const SHORT: BackgammonOptions = { ...STANDARD, shortGame: true };
export const CASUAL: BackgammonOptions = { ...STANDARD, mustUseBothDice: false, countGammons: false };

export const PRESETS: Preset<BackgammonOptions>[] = [
  {
    id: "standard",
    name: "Standard (no doubling cube)",
    description:
      "Classic backgammon with 15 checkers each. You must use both dice when you can, and gammons count double. The doubling cube is left out, which is how most people learn.",
    options: STANDARD,
  },
  {
    id: "short",
    name: "Short game (3 checkers each)",
    description:
      "Each side has just 3 checkers, starting deep in the other side's home board. Games are quick, so hitting, the bar and bearing off come up fast.",
    options: SHORT,
  },
  {
    id: "casual",
    name: "Casual (free dice)",
    description:
      "Standard layout, but you may skip part of your roll instead of being forced to use both dice, and every win counts as 1 point. A common kitchen-table way to play.",
    options: CASUAL,
  },
];

export const SWITCHES: SwitchInfo<BackgammonOptions>[] = [
  {
    key: "shortGame",
    label: "Short game: 3 checkers each",
    changes: "Each side starts with 3 checkers on the far side's 24, 23 and 22 points instead of 15.",
    ruleIds: ["setup", "goal"],
  },
  {
    key: "mustUseBothDice",
    label: "Must use both dice",
    changes: "If you can play both dice you must, and if only one fits you must play the larger. Off: play any part of the roll.",
    ruleIds: ["use.both"],
  },
  {
    key: "countGammons",
    label: "Gammons count double",
    changes: "Winning before the loser bears off any checker scores 2 points (3 with a checker still deep behind).",
    ruleIds: ["win.gammon"],
  },
];

export function presetById(id: string): Preset<BackgammonOptions> {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown backgammon preset: ${id}`);
  return p;
}

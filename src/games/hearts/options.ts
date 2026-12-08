import type { Preset, SwitchInfo } from "../../core/game";

/** Rule switches for Hearts. Every switch is player-facing. */
export interface HeartsOptions {
  /** The match ends when someone reaches this score. Set by the preset. */
  target: number;
  /** Before each hand, pass three cards (left, right, across, then hold). */
  passing: boolean;
  /** Taking every heart and the Q♠ gives everyone else 26 points instead. */
  moon: boolean;
  /** Whoever takes the J♦ subtracts 10 points. */
  jackDiamonds: boolean;
}

export const CLASSIC: HeartsOptions = { target: 100, passing: true, moon: true, jackDiamonds: false };
export const QUICK: HeartsOptions = { target: 50, passing: false, moon: true, jackDiamonds: false };
export const JACK: HeartsOptions = { target: 100, passing: true, moon: true, jackDiamonds: true };

export const PRESETS: Preset<HeartsOptions>[] = [
  {
    id: "quick",
    name: "Short match (to 50)",
    description:
      "Four players, 13 cards each, no passing. Follow suit if you can; hearts are worth a point each and the Q♠ 13. The match ends when someone reaches 50, and the lowest score wins.",
    options: QUICK,
  },
  {
    id: "classic",
    name: "Classic (to 100)",
    description: "The full game: before each hand you pass three cards, left, then right, then across, then keep them. Shooting the moon gives everyone else 26. First to 100 ends it.",
    options: CLASSIC,
  },
  {
    id: "jack",
    name: "Jack of diamonds",
    description: "Classic rules, plus a reward card: whoever takes the J♦ subtracts 10 points, so there is something worth winning tricks for.",
    options: JACK,
  },
];

export const SWITCHES: SwitchInfo<HeartsOptions>[] = [
  { key: "passing", label: "Pass three cards", changes: "Before each hand, pass three cards, rotating left, right, across and hold.", ruleIds: ["pass"] },
  { key: "moon", label: "Shooting the moon", changes: "Taking all 26 penalty points gives them to everyone else instead.", ruleIds: ["moon"] },
  { key: "jackDiamonds", label: "J♦ is minus 10", changes: "Whoever takes the J♦ subtracts 10 points.", ruleIds: ["score"] },
];

export function presetById(id: string): Preset<HeartsOptions> {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown hearts preset: ${id}`);
  return p;
}

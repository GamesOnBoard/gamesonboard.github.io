import type { Preset, SwitchInfo } from "../../core/game";

/** Rule switches for Liar's Dice. Every switch is player-facing. */
export interface LiarsOptions {
  /** Ones count as any number (and cannot be bid on their own). */
  wildOnes: boolean;
  /** A player may call a bid exactly right instead of calling it a lie. */
  spotOn: boolean;
  /** Start with three dice each instead of five, for a short game. */
  threeDice: boolean;
}

export const STANDARD: LiarsOptions = { wildOnes: true, spotOn: false, threeDice: false };
export const PLAIN: LiarsOptions = { wildOnes: false, spotOn: false, threeDice: false };
export const SPOT: LiarsOptions = { wildOnes: true, spotOn: true, threeDice: true };

export const PRESETS: Preset<LiarsOptions>[] = [
  {
    id: "standard",
    name: "Liar's Dice (ones wild)",
    description:
      "Five hidden dice each. Players take turns bidding how many of a number are showing across both cups, each bid higher than the last, until someone calls the last bid a lie. Ones are wild. The loser of each challenge loses a die.",
    options: STANDARD,
  },
  {
    id: "plain",
    name: "No wild ones",
    description: "Every number counts only as itself, and ones can be bid like any other number. Bids run lower and the odds are easier to count.",
    options: PLAIN,
  },
  {
    id: "spot",
    name: "Spot on, 3 dice",
    description: "A quick game with three dice each, where a player may also call the last bid exactly right. Getting it exactly right takes a die from the bidder.",
    options: SPOT,
  },
];

export const SWITCHES: SwitchInfo<LiarsOptions>[] = [
  { key: "wildOnes", label: "Ones are wild", changes: "Ones count toward every bid and cannot be bid on their own.", ruleIds: ["count"] },
  { key: "spotOn", label: "Spot-on call", changes: "A player may claim the last bid is exactly right instead of calling it a lie.", ruleIds: ["spot"] },
  { key: "threeDice", label: "3 dice each", changes: "Each player starts with three dice instead of five.", ruleIds: ["setup"] },
];

export function presetById(id: string): Preset<LiarsOptions> {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown liar's dice preset: ${id}`);
  return p;
}

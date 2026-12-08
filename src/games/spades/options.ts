import type { Preset, SwitchInfo } from "../../core/game";

/** Rule switches for Spades. Every switch is player-facing. */
export interface SpadesOptions {
  /** Play to 250 instead of 500. */
  short: boolean;
  /** A player may bid nil: to take no tricks at all, for 100 points. */
  nil: boolean;
  /** Every 10 overtricks ("bags") a team collects costs it 100 points. */
  bags: boolean;
}

export const STANDARD: SpadesOptions = { short: false, nil: true, bags: true };
export const SHORT: SpadesOptions = { short: true, nil: true, bags: true };
export const SIMPLE: SpadesOptions = { short: true, nil: false, bags: false };

export const PRESETS: Preset<SpadesOptions>[] = [
  {
    id: "short",
    name: "Short match (to 250)",
    description: "Four players in two partnerships. Each player bids how many tricks they will take; spades are always trump. Nil bids and bag penalties included. First team to 250 wins.",
    options: SHORT,
  },
  {
    id: "standard",
    name: "Full match (to 500)",
    description: "The usual partnership game to 500 points, with nil bids and the 10-bag penalty.",
    options: STANDARD,
  },
  {
    id: "simple",
    name: "Simple scoring",
    description: "A first game to 250 without nil bids or bag penalties: just bid, make it and score.",
    options: SIMPLE,
  },
];

export const SWITCHES: SwitchInfo<SpadesOptions>[] = [
  { key: "short", label: "Play to 250", changes: "The match ends at 250 points instead of 500.", ruleIds: ["score"] },
  { key: "nil", label: "Nil bids", changes: "Players may bid nil (no tricks) for 100 points, or lose 100.", ruleIds: ["bid", "score"] },
  { key: "bags", label: "Bag penalty", changes: "Every 10 overtricks a team collects costs 100 points.", ruleIds: ["score"] },
];

export function presetById(id: string): Preset<SpadesOptions> {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown spades preset: ${id}`);
  return p;
}

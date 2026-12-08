import type { Preset, SwitchInfo } from "../../core/game";

/** Rule switches for Gin Rummy. Every switch is player-facing. */
export interface GinOptions {
  /** Play to 50 instead of 100. */
  short: boolean;
  /** No knocking: a hand can only end with gin (or a dead stock). */
  ginOnly: boolean;
  /** No 25-point bonus for an undercut. */
  noUndercutBonus: boolean;
}

export const STANDARD: GinOptions = { short: false, ginOnly: false, noUndercutBonus: false };
export const SHORT: GinOptions = { short: true, ginOnly: false, noUndercutBonus: false };
export const GIN_ONLY: GinOptions = { short: true, ginOnly: true, noUndercutBonus: false };

export const PRESETS: Preset<GinOptions>[] = [
  {
    id: "short",
    name: "Short match (to 50)",
    description: "Two players, ten cards each. Draw, discard and build sets and runs; knock with 10 or less in unmatched cards, or go gin with none. First to 50 wins.",
    options: SHORT,
  },
  {
    id: "standard",
    name: "Full match (to 100)",
    description: "The usual game to 100 points, with gin and undercut bonuses.",
    options: STANDARD,
  },
  {
    id: "ginonly",
    name: "Gin only",
    description: "Knocking is not allowed: a hand only ends when someone matches all ten cards.",
    options: GIN_ONLY,
  },
];

export const SWITCHES: SwitchInfo<GinOptions>[] = [
  { key: "short", label: "Play to 50", changes: "The match ends at 50 points instead of 100.", ruleIds: ["score"] },
  { key: "ginOnly", label: "Gin only", changes: "Players may not knock; only gin ends a hand.", ruleIds: ["knock"] },
  { key: "noUndercutBonus", label: "No undercut bonus", changes: "An undercut scores the difference only, without the 25-point bonus.", ruleIds: ["score"] },
];

export function presetById(id: string): Preset<GinOptions> {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown gin preset: ${id}`);
  return p;
}

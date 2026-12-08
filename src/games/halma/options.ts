import type { Preset, SwitchInfo } from "../../core/game";

/** Rule switches for Chinese Checkers (two players). Every switch is player-facing. */
export interface HalmaOptions {
  /** 6 pegs each in a 3-row triangle instead of 10 in a 4-row triangle. */
  small: boolean;
  /** Long hops: jump a single peg from any distance, landing the same distance beyond it. */
  longHops: boolean;
}

export const STANDARD: HalmaOptions = { small: false, longHops: false };
export const QUICK: HalmaOptions = { small: true, longHops: false };
export const LONG: HalmaOptions = { small: false, longHops: true };

export const PRESETS: Preset<HalmaOptions>[] = [
  {
    id: "standard",
    name: "Two players, 10 pegs",
    description:
      "Race your 10 pegs across the star into the opposite point. Step to a neighbouring hole, or hop over any peg next to you, and keep hopping as far as the chain goes.",
    options: STANDARD,
  },
  {
    id: "quick",
    name: "6 pegs",
    description: "The same race with 6 pegs each. A short game that shows how hop chains and ladders work.",
    options: QUICK,
  },
  {
    id: "long",
    name: "Long hops",
    description: "A fast variant: you may hop a peg from far away, as long as the holes between are empty and you land the same distance past it.",
    options: LONG,
  },
];

export const SWITCHES: SwitchInfo<HalmaOptions>[] = [
  { key: "small", label: "6 pegs each", changes: "Smaller armies: 6 pegs in a 3-row triangle.", ruleIds: ["setup", "win"] },
  { key: "longHops", label: "Long hops", changes: "Hop a lone peg from any distance, landing the same distance beyond it.", ruleIds: ["hop"] },
];

export function presetById(id: string): Preset<HalmaOptions> {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown chinese checkers preset: ${id}`);
  return p;
}

import type { Preset, SwitchInfo } from "../../core/game";

/** Rule switches for Crazy Eights. Every switch is player-facing. */
export interface EightsOptions {
  /** A player who cannot play draws one card only, then plays it if they can or passes. */
  drawOne: boolean;
  /** Play the match to 50 points instead of 100. */
  short: boolean;
}

export const STANDARD: EightsOptions = { drawOne: false, short: false };
export const DRAW_ONE: EightsOptions = { drawOne: true, short: false };
export const SHORT: EightsOptions = { drawOne: false, short: true };

export const PRESETS: Preset<EightsOptions>[] = [
  {
    id: "standard",
    name: "Crazy Eights (to 100)",
    description:
      "Two players, seven cards each. Match the top card by suit or rank; eights are wild and let you name the next suit. Can't play? Draw until you can. Go out first to score the cards left in your opponent's hand.",
    options: STANDARD,
  },
  {
    id: "drawone",
    name: "Draw one card",
    description: "A player who cannot play draws just one card, plays it if it fits, and otherwise passes. Hands stay smaller and the game moves faster.",
    options: DRAW_ONE,
  },
  {
    id: "short",
    name: "Short match (to 50)",
    description: "The standard rules, played to 50 points.",
    options: SHORT,
  },
];

export const SWITCHES: SwitchInfo<EightsOptions>[] = [
  { key: "drawOne", label: "Draw one card", changes: "A player who cannot play draws only one card, then plays it or passes.", ruleIds: ["draw"] },
  { key: "short", label: "Play to 50", changes: "The match goes to 50 points instead of 100.", ruleIds: ["match"] },
];

export function presetById(id: string): Preset<EightsOptions> {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown crazy eights preset: ${id}`);
  return p;
}

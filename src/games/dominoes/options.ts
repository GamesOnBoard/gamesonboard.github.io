import type { Preset, SwitchInfo } from "../../core/game";

/** Rule switches for Dominoes. Every switch is player-facing. */
export interface DominoOptions {
  /** Draw game: a player who cannot play draws from the boneyard. Otherwise the block game: they pass. */
  draw: boolean;
  /** Play the match to 100 points instead of 50. */
  long: boolean;
  /** When a hand is blocked, the winner scores both hands' pips, not only the loser's. */
  allPips: boolean;
}

export const BLOCK: DominoOptions = { draw: false, long: false, allPips: false };
export const DRAW: DominoOptions = { draw: true, long: false, allPips: false };
export const LONG: DominoOptions = { draw: false, long: true, allPips: true };

export const PRESETS: Preset<DominoOptions>[] = [
  {
    id: "block",
    name: "Block dominoes (to 50)",
    description:
      "Two players, a double-six set, seven tiles each. Match a tile to an open end of the line. If you cannot play, you pass. Go out first, or have the fewest pips when the game blocks, and you score your opponent's pips.",
    options: BLOCK,
  },
  {
    id: "draw",
    name: "Draw dominoes (to 50)",
    description: "The same, but a player who cannot play must draw from the boneyard until they can. Hands are longer and passing is rarer.",
    options: DRAW,
  },
  {
    id: "long",
    name: "Block, to 100, all pips",
    description: "A longer block match. When a hand blocks, the player with fewer pips scores the pips in both hands.",
    options: LONG,
  },
];

export const SWITCHES: SwitchInfo<DominoOptions>[] = [
  { key: "draw", label: "Draw from the boneyard", changes: "A player who cannot play draws tiles until they can, instead of passing.", ruleIds: ["stuck"] },
  { key: "long", label: "Play to 100", changes: "The match goes to 100 points instead of 50.", ruleIds: ["match"] },
  { key: "allPips", label: "Blocked: count both hands", changes: "When a hand blocks, the winner scores the pips in both hands.", ruleIds: ["blocked"] },
];

export function presetById(id: string): Preset<DominoOptions> {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown dominoes preset: ${id}`);
  return p;
}

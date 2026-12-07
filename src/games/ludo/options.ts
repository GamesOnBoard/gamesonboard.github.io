import type { Preset, SwitchInfo } from "../../core/game";

/** Rule switches for Ludo. Every switch is player-facing. */
export interface LudoOptions {
  /** 4 players, or 2 players on opposite corners (Red and Yellow). */
  fourPlayers: boolean;
  /** Star squares are safe: nobody can be captured there. Start squares are always safe. */
  safeStars: boolean;
  /** Two tokens of one colour on a square form a block that no other token may pass or land on. */
  blocks: boolean;
  /** Capturing a token or bringing one home earns another roll. */
  bonusRolls: boolean;
}

export const CLASSIC: LudoOptions = { fourPlayers: true, safeStars: true, blocks: false, bonusRolls: true };
export const DUEL: LudoOptions = { ...CLASSIC, fourPlayers: false };
export const BLOCKS: LudoOptions = { ...CLASSIC, blocks: true, safeStars: false };

export const PRESETS: Preset<LudoOptions>[] = [
  {
    id: "classic",
    name: "Classic (4 players)",
    description:
      "Four players race four tokens each around the board and into their home column. Roll a 6 to bring a token out, roll again after a 6, capture by landing on a rival, and stars are safe.",
    options: CLASSIC,
  },
  {
    id: "duel",
    name: "Two players",
    description: "The same rules with just Red and Yellow, on opposite corners. Quicker, and every capture matters more.",
    options: DUEL,
  },
  {
    id: "blocks",
    name: "Blocks",
    description:
      "A popular house rule: two tokens of one colour on a square make a wall nobody can pass, and the stars are not safe. Games become more tactical.",
    options: BLOCKS,
  },
];

export const SWITCHES: SwitchInfo<LudoOptions>[] = [
  { key: "fourPlayers", label: "Four players", changes: "Four players, one per corner. Off: Red against Yellow only.", ruleIds: ["setup"] },
  { key: "safeStars", label: "Stars are safe", changes: "Tokens on a star square cannot be captured. Start squares are always safe.", ruleIds: ["safe"] },
  { key: "blocks", label: "Blocks", changes: "Two tokens of one colour on a square stop every other token from passing or landing there.", ruleIds: ["block"] },
  { key: "bonusRolls", label: "Bonus rolls", changes: "Capturing a token or bringing one home earns another roll.", ruleIds: ["bonus"] },
];

export function presetById(id: string): Preset<LudoOptions> {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown ludo preset: ${id}`);
  return p;
}

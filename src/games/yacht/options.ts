import type { Preset, SwitchInfo } from "../../core/game";

/** Rule switches for Yacht. Every switch is player-facing. */
export interface YachtOptions {
  /** 35 bonus points for 63 or more in the six number boxes. */
  upperBonus: boolean;
  /** Adds Three of a Kind and Small Straight (four in a run) to the score sheet. */
  extraBoxes: boolean;
}

export const CLASSIC: YachtOptions = { upperBonus: false, extraBoxes: false };
export const BONUS: YachtOptions = { upperBonus: true, extraBoxes: false };
export const EXTENDED: YachtOptions = { upperBonus: true, extraBoxes: true };

export const PRESETS: Preset<YachtOptions>[] = [
  {
    id: "classic",
    name: "Yacht (classic sheet)",
    description:
      "Five dice, three rolls a turn, twelve boxes to fill: Ones to Sixes, Full House, Four of a Kind, Little Straight, Big Straight, Choice and Yacht. Highest total wins.",
    options: CLASSIC,
  },
  {
    id: "bonus",
    name: "With number bonus",
    description: "The same sheet, plus 35 bonus points for scoring 63 or more in the six number boxes. Now the number boxes need planning.",
    options: BONUS,
  },
  {
    id: "extended",
    name: "Extended sheet",
    description: "Adds Three of a Kind and Small Straight to the sheet, with the number bonus. Fourteen turns each.",
    options: EXTENDED,
  },
];

export const SWITCHES: SwitchInfo<YachtOptions>[] = [
  { key: "upperBonus", label: "Number bonus", changes: "Score 35 extra for 63 or more in Ones to Sixes.", ruleIds: ["bonus"] },
  { key: "extraBoxes", label: "Extra boxes", changes: "Adds Three of a Kind and Small Straight to the score sheet.", ruleIds: ["boxes"] },
];

export function presetById(id: string): Preset<YachtOptions> {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown yacht preset: ${id}`);
  return p;
}

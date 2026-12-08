import type { Preset, SwitchInfo } from "../../core/game";

/** Rule switches for Dots and Boxes. Every switch is player-facing. */
export interface DotsOptions {
  /** 5x5 boxes (36 dots) instead of 3x3 boxes (16 dots). */
  big: boolean;
  /** The outer border is already drawn when the game starts. */
  border: boolean;
}

export const SMALL: DotsOptions = { big: false, border: false };
export const LARGE: DotsOptions = { big: true, border: false };
export const BORDER: DotsOptions = { big: true, border: true };

export const PRESETS: Preset<DotsOptions>[] = [
  {
    id: "small",
    name: "3x3 boxes",
    description:
      "A 4-by-4 grid of dots. Take turns joining two neighbouring dots. Close the fourth side of a box to claim it and draw again. Most boxes wins.",
    options: SMALL,
  },
  {
    id: "large",
    name: "5x5 boxes",
    description: "A 6-by-6 grid of dots and 25 boxes. Long chains of boxes form, and the fight is over who has to open the first one.",
    options: LARGE,
  },
  {
    id: "border",
    name: "Border drawn",
    description: "5x5 boxes with the outside edge already drawn, as some players in Sweden play it. Every line goes inside, so boxes fall sooner.",
    options: BORDER,
  },
];

export const SWITCHES: SwitchInfo<DotsOptions>[] = [
  { key: "big", label: "5x5 boxes", changes: "Play with 25 boxes instead of 9.", ruleIds: ["setup"] },
  { key: "border", label: "Border drawn", changes: "The outer edge of the grid starts already drawn.", ruleIds: ["setup"] },
];

export function presetById(id: string): Preset<DotsOptions> {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown dots preset: ${id}`);
  return p;
}

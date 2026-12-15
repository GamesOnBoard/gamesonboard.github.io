import type { Preset, SwitchInfo } from "../../core/game";

/** Rule switches for Go. Every switch is player-facing. */
export interface GoOptions {
  /** A 7x7 board instead of 9x9: a very short game for first steps. */
  small: boolean;
  /**
   * Territory scoring (empty points you surround plus stones you captured)
   * instead of area scoring (your stones plus the empty points you surround).
   */
  territory: boolean;
}

export const NINE: GoOptions = { small: false, territory: false };
export const SEVEN: GoOptions = { small: true, territory: false };
export const TERRITORY: GoOptions = { small: false, territory: true };

/**
 * Territory scoring stays a rule switch, but has no recorded games: our bots play
 * dead stones out instead of agreeing on them, which territory counting punishes,
 * so the result would not match KataGo's own estimate.
 */
export const PRESETS: Preset<GoOptions>[] = [
  {
    id: "nine",
    name: "9x9, area scoring",
    description:
      "The standard small board. Place stones to surround empty points; a group with no free points next to it is captured. At the end, your stones plus the space you surround is your score. White gets 7.5 points (komi) for moving second.",
    options: NINE,
  },
  {
    id: "seven",
    name: "7x7 board",
    description: "A tiny board for a first look. Every fight touches the edge, so captures and life and death come up fast.",
    options: SEVEN,
  },
];

export const SWITCHES: SwitchInfo<GoOptions>[] = [
  { key: "small", label: "7x7 board", changes: "Play on a 7x7 board instead of 9x9.", ruleIds: ["setup", "score"] },
  { key: "territory", label: "Territory scoring", changes: "Count surrounded empty points plus captures, instead of stones plus surrounded points.", ruleIds: ["score"] },
];

export function presetById(id: string): Preset<GoOptions> {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown go preset: ${id}`);
  return p;
}

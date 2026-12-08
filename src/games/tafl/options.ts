import type { Preset, SwitchInfo } from "../../core/game";

/** Rule switches for Tafl. Every switch is player-facing. */
export interface TaflOptions {
  /** Tablut: 9x9 board, 16 attackers against 8 defenders and the king. Otherwise Brandubh, 7x7. */
  tablut: boolean;
  /** The king escapes by reaching any edge square, not only a corner. */
  edgeEscape: boolean;
  /** The king must always be surrounded on four sides to be captured. */
  strongKing: boolean;
}

export const BRANDUBH: TaflOptions = { tablut: false, edgeEscape: false, strongKing: false };
export const TABLUT: TaflOptions = { tablut: true, edgeEscape: true, strongKing: false };
export const STRONG: TaflOptions = { tablut: false, edgeEscape: false, strongKing: true };

export const PRESETS: Preset<TaflOptions>[] = [
  {
    id: "brandubh",
    name: "Brandubh (7x7)",
    description:
      "The small Irish and Welsh member of the Tafl family. Eight attackers try to trap the king; the king and four defenders try to get him to a corner. Pieces are taken by sandwiching them.",
    options: BRANDUBH,
  },
  {
    id: "tablut",
    name: "Tablut (9x9)",
    description: "The Sámi game recorded by Linnaeus in 1732: sixteen attackers against eight defenders and the king, who escapes by reaching any edge square.",
    options: TABLUT,
  },
  {
    id: "strong",
    name: "Brandubh, strong king",
    description: "Brandubh where the king can only be captured by surrounding him on all four sides, which makes the defenders' job easier.",
    options: STRONG,
  },
];

export const SWITCHES: SwitchInfo<TaflOptions>[] = [
  { key: "tablut", label: "9x9 Tablut layout", changes: "Play on 9 by 9 with 16 attackers, 8 defenders and the king.", ruleIds: ["setup"] },
  { key: "edgeEscape", label: "Escape to any edge", changes: "The king wins by reaching any edge square, not only a corner.", ruleIds: ["win", "squares"] },
  { key: "strongKing", label: "Strong king", changes: "The king is only captured when surrounded on all four sides.", ruleIds: ["king"] },
];

export function presetById(id: string): Preset<TaflOptions> {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown tafl preset: ${id}`);
  return p;
}

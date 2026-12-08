import type { Preset, SwitchInfo } from "../../core/game";

/** Rule switches for Chess. Every switch is player-facing. */
export interface ChessOptions {
  /** Teaching start with only kings and pawns. */
  pawnsOnly: boolean;
  /** Castling is not allowed. */
  noCastling: boolean;
  /** Stalemate counts as a win for the side that delivers it (an old rule), not a draw. */
  stalemateWins: boolean;
}

export const STANDARD: ChessOptions = { pawnsOnly: false, noCastling: false, stalemateWins: false };
export const PAWNS: ChessOptions = { pawnsOnly: true, noCastling: false, stalemateWins: false };
export const NO_CASTLING: ChessOptions = { pawnsOnly: false, noCastling: true, stalemateWins: false };

export const PRESETS: Preset<ChessOptions>[] = [
  {
    id: "standard",
    name: "Chess",
    description: "The standard game: checkmate the opposing king. Castling, en passant and promotion included; stalemate, repetition and the 50-move rule are draws.",
    options: STANDARD,
  },
  {
    id: "pawns",
    name: "Learning game: kings and pawns",
    description: "Only kings and pawns. A classic first lesson in pawn races, promotion and the opposition.",
    options: PAWNS,
  },
  {
    id: "nocastling",
    name: "No castling",
    description: "Standard chess without castling, so both kings must find safety on foot.",
    options: NO_CASTLING,
  },
];

export const SWITCHES: SwitchInfo<ChessOptions>[] = [
  { key: "pawnsOnly", label: "Kings and pawns only", changes: "Start with only kings and pawns.", ruleIds: ["setup"] },
  { key: "noCastling", label: "No castling", changes: "Castling is not allowed.", ruleIds: ["castle"] },
  { key: "stalemateWins", label: "Stalemate wins", changes: "The side that stalemates the other wins instead of drawing.", ruleIds: ["draw"] },
];

export function presetById(id: string): Preset<ChessOptions> {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown chess preset: ${id}`);
  return p;
}

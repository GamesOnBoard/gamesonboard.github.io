/**
 * The shared interface every game package implements.
 *
 * The engine is the single source of truth for what is legal. Bots search over
 * it, and the explainer only states facts the engine and search produced.
 */

/** Player index. Two-player games use 0 and 1. */
export type PlayerId = 0 | 1;

export interface GameResult {
  /** Winning player (0-based seat), or null for a draw. */
  winner: number | null;
  /** The rule that ended the game, keyed into the game's rule text. */
  ruleId: string;
  /** Short plain-language reason, e.g. "Light has no pieces left". */
  reason: string;
}

export interface GameEngine<S, M> {
  readonly gameId: string;
  /** Player whose turn it is. */
  currentPlayer(state: S): PlayerId;
  /** Every legal move in this state. Empty when the game is over. */
  legalMoves(state: S): M[];
  /** Returns a new state; never mutates the input. */
  apply(state: S, move: M): S;
  /** Null while the game is still going. */
  result(state: S): GameResult | null;
  /** Stable string id for a move, unique among the legal moves of a state. */
  moveKey(move: M): string;
  /** Rule ids this move relies on, keyed into the game's rule text. */
  ruleIds(state: S, move: M): string[];
  /**
   * Optional static estimate of how good the position is for `player`, from 0
   * (lost) to 1 (won). Lets bots cut random playouts short.
   */
  heuristic?(state: S, player: PlayerId): number;
  /**
   * Optional cheap, roughly sensible move for random playouts. Games where
   * purely random play is misleading (Dots and Boxes) use it; others pick
   * uniformly at random.
   */
  playoutMove?(state: S, rng: import("./rng").Rng): M;
  /**
   * Optional shortlist of moves worth searching, for games with very many
   * legal moves (Gomoku, Go). Must be a non-empty subset of legalMoves while
   * the game is going. Explanations still count every legal move.
   */
  searchMoves?(state: S): M[];
}

/** One paragraph of rule text, written in our own words. */
export interface RuleText {
  id: string;
  title: string;
  summary: string;
}

/** A named group of rule switches that players can pick. */
export interface Preset<O> {
  id: string;
  name: string;
  description: string;
  options: O;
}

/** Describes one rule switch for the viewer's Advanced panel. */
export interface SwitchInfo<O> {
  key: keyof O;
  label: string;
  /** One line: what flipping this switch changes. */
  changes: string;
  /** Rule ids whose text this switch changes. */
  ruleIds: string[];
}

/** A game with dice: some steps are random rolls rather than a player's choice. */
export interface ChanceEngine<S, M> extends GameEngine<S, M> {
  /** True when the next step is a dice roll. */
  needsRoll(state: S): boolean;
  roll(state: S, rng: import("./rng").Rng): S;
  /** Cheap, roughly sensible turn used inside rollouts (rolled dice required). */
  quickTurn(state: S, rng: import("./rng").Rng): S;
}

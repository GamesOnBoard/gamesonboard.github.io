import type { GameEngine, PlayerId } from "../core/game";
import { mulberry32, type Rng } from "../core/rng";
import type { BotLevel, SearchResult } from "./mcts";

/**
 * Depth-limited alpha-beta search for two-player games with a position
 * estimate. It suits tactical games (Tafl, chess-like games), where a single
 * reply can decide the game and random playouts miss it.
 *
 * Every root move gets its own full search, so the explainer can compare the
 * chosen move with the alternatives. Values are win chances for the mover,
 * 0..1, taken from the engine's heuristic at the leaves.
 */
export interface AlphaBetaLevel extends BotLevel {
  /** Plies searched below each root move (0 = judge the move by the estimate alone). */
  depth: number;
  /** Random noise added to each root move's value, so weaker bots err. */
  noise: number;
}

export function alphaBetaSearch<S, M>(
  engine: GameEngine<S, M>,
  root: S,
  level: AlphaBetaLevel,
  rng: Rng = mulberry32(1),
  /** Optional ordering hint: higher first (captures, checks). */
  order?: (s: S, m: M) => number,
): SearchResult<M> {
  const moves = engine.legalMoves(root);
  if (moves.length === 0) throw new Error("No legal moves to search");
  const me = engine.currentPlayer(root);
  let nodes = 0;
  const shortlist = (s: S) => {
    const ms = engine.searchMoves ? engine.searchMoves(s) : engine.legalMoves(s);
    if (!order || ms.length < 2) return ms;
    return ms.map((m) => ({ m, k: order(s, m) })).sort((a, b) => b.k - a.k).map((x) => x.m);
  };
  /** Value of `s` for `me`, searching `depth` more plies. */
  const search = (s: S, depth: number, alpha: number, beta: number, ply: number): number => {
    nodes++;
    const r = engine.result(s);
    // Faster wins (and slower losses) score slightly better.
    if (r) return r.winner === null ? 0.5 : r.winner === me ? 1 - ply * 1e-4 : ply * 1e-4;
    // Estimates stay strictly between a certain loss and a certain win, so a real mate always beats a good-looking position.
    if (depth === 0) return 0.01 + 0.98 * engine.heuristic!(s, me as PlayerId);
    const maximizing = engine.currentPlayer(s) === me;
    let best = maximizing ? -1 : 2;
    for (const m of shortlist(s)) {
      const v = search(engine.apply(s, m), depth - 1, alpha, beta, ply + 1);
      if (maximizing) {
        if (v > best) best = v;
        if (best > alpha) alpha = best;
      } else {
        if (v < best) best = v;
        if (best < beta) beta = best;
      }
      if (alpha >= beta) break;
    }
    return best;
  };
  if (moves.length === 1) return { move: moves[0], candidates: [{ move: moves[0], visits: 1, winRate: search(engine.apply(root, moves[0]), level.depth, -1, 2, 1) }], iterations: 1 };
  // A forced reply (searchMoves narrowed it) still lists every legal move for the record.
  const forced = engine.searchMoves ? engine.searchMoves(root) : moves;
  const keyOf = (m: M) => engine.moveKey(m);
  const forcedKeys = new Set(forced.map(keyOf));
  const scored = moves.map((m) => {
    const before = nodes;
    const value = search(engine.apply(root, m), level.depth, -1, 2, 1);
    const inForced = forcedKeys.has(keyOf(m));
    return { move: m, winRate: value, visits: nodes - before, key: value + (rng() - 0.5) * 2 * level.noise + (inForced ? 0 : -10) };
  });
  scored.sort((a, b) => b.key - a.key);
  const [chosen, ...rest] = scored;
  rest.sort((a, b) => b.winRate - a.winRate);
  const candidates = [chosen, ...rest].map(({ move, visits, winRate }) => ({ move, visits, winRate: Math.min(1, Math.max(0, winRate)) }));
  return { move: chosen.move, candidates, iterations: nodes };
}

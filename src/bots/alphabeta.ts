import type { GameEngine, PlayerId } from "../core/game";
import { mulberry32, type Rng } from "../core/rng";
import type { BotLevel, SearchResult } from "./mcts";

/**
 * Alpha-beta search for two-player games with a position estimate. It suits
 * tactical games (chess family, checkers, Tafl), where a single reply can
 * decide the game and random playouts miss it.
 *
 * Strength comes from three standard techniques:
 * - iterative deepening up to `depth`, inside a node budget, so the bot always
 *   has a complete answer and the budget (not the clock) keeps replays
 *   reproducible;
 * - a transposition table (when the engine can name a position), which also
 *   supplies the best move found last time to search first;
 * - a quiescence search over "noisy" moves (captures, promotions), so the bot
 *   never stops counting in the middle of an exchange and hangs a piece.
 *
 * Every root move gets its own full-window value, so the explainer can compare
 * the chosen move with the alternatives honestly. Values are win chances for
 * the mover, 0..1, taken from the engine's heuristic at quiet leaves.
 */
export interface AlphaBetaLevel extends BotLevel {
  /** Deepest full-width search, in plies below each root move (0 = judge the move by the estimate alone). */
  depth: number;
  /** Random noise added to each root move's value, so weaker bots err. */
  noise: number;
  /** Node budget for iterative deepening. Without one, the search goes straight to `depth`. */
  nodes?: number;
  /** Extra plies of captures-only search at the leaves (needs `noisy`). Default 0. */
  quiesce?: number;
}

export interface SearchHooks<S, M> {
  /** Ordering hint: higher first (captures, checks). */
  order?: (s: S, m: M) => number;
  /** Moves that must be followed past the horizon: captures, promotions. */
  noisy?: (s: S, m: M) => boolean;
  /** A string naming the position, for the transposition table. */
  key?: (s: S) => string;
}

interface Entry<M> {
  depth: number;
  value: number;
  /** 0 exact, 1 lower bound, 2 upper bound. */
  flag: 0 | 1 | 2;
  best: M | null;
}

export function alphaBetaSearch<S, M>(
  engine: GameEngine<S, M>,
  root: S,
  level: AlphaBetaLevel,
  rng: Rng = mulberry32(1),
  hooksOrOrder?: SearchHooks<S, M> | ((s: S, m: M) => number),
): SearchResult<M> {
  // An MCTS level passed here by mistake has no depth, and the search would never stop.
  if (!Number.isInteger(level.depth) || level.depth < 1) throw new Error(`alpha-beta level "${level.id}" needs a whole-number depth of 1 or more`);
  const hooks: SearchHooks<S, M> = typeof hooksOrOrder === "function" ? { order: hooksOrOrder } : (hooksOrOrder ?? {});
  const moves = engine.legalMoves(root);
  if (moves.length === 0) throw new Error("No legal moves to search");
  const me = engine.currentPlayer(root);
  const keyOf = (m: M) => engine.moveKey(m);
  const tt = new Map<string, Entry<M>>();
  const qDepth = hooks.noisy ? (level.quiesce ?? 0) : 0;
  const budget = level.nodes ?? Infinity;
  let nodes = 0;
  let outOfBudget = false;

  const ordered = (s: S, ms: M[], first: M | null): M[] => {
    const firstKey = first === null ? null : keyOf(first);
    if (!hooks.order && firstKey === null) return ms;
    return ms
      .map((m) => ({ m, k: (firstKey !== null && keyOf(m) === firstKey ? 1e9 : 0) + (hooks.order ? hooks.order(s, m) : 0) }))
      .sort((a, b) => b.k - a.k)
      .map((x) => x.m);
  };
  const leaf = (s: S) => 0.01 + 0.98 * engine.heuristic!(s, me as PlayerId);
  const terminal = (s: S, ply: number): number | null => {
    const r = engine.result(s);
    // Faster wins (and slower losses) score slightly better.
    if (r) return r.winner === null ? 0.5 : r.winner === me ? 1 - ply * 1e-4 : ply * 1e-4;
    return null;
  };

  /** Captures-only search: the side to move may also stand pat on the estimate. */
  const quiesce = (s: S, alpha: number, beta: number, ply: number, left: number): number => {
    nodes++;
    const t = terminal(s, ply);
    if (t !== null) return t;
    const stand = leaf(s);
    if (left <= 0) return stand;
    const all = engine.legalMoves(s);
    const ms = all.filter((m) => hooks.noisy!(s, m));
    // When every legal move is noisy (a forced capture), the side to move cannot stand pat.
    if (ms.length > 0 && ms.length === all.length) return forcedNoisy(s, ms, alpha, beta, ply, left);
    const maximizing = engine.currentPlayer(s) === me;
    if (maximizing) {
      if (stand >= beta) return stand;
      if (stand > alpha) alpha = stand;
    } else {
      if (stand <= alpha) return stand;
      if (stand < beta) beta = stand;
    }
    let best = stand;
    for (const m of ordered(s, ms, null)) {
      const v = quiesce(engine.apply(s, m), alpha, beta, ply + 1, left - 1);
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

  /** Forced noisy moves: search them all, with no stand-pat option. */
  const forcedNoisy = (s: S, ms: M[], alpha: number, beta: number, ply: number, left: number): number => {
    const maximizing = engine.currentPlayer(s) === me;
    let best = maximizing ? -1 : 2;
    for (const m of ordered(s, ms, null)) {
      const v = quiesce(engine.apply(s, m), alpha, beta, ply + 1, left - 1);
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

  /** Value of `s` for `me`, searching `depth` more plies. */
  const search = (s: S, depth: number, alpha: number, beta: number, ply: number): number => {
    nodes++;
    if (nodes > budget) outOfBudget = true;
    const t = terminal(s, ply);
    if (t !== null) return t;
    if (depth <= 0) return qDepth > 0 ? quiesce(s, alpha, beta, ply, qDepth) : leaf(s);
    const key = hooks.key ? hooks.key(s) : null;
    const hit = key !== null ? tt.get(key) : undefined;
    if (hit && hit.depth >= depth) {
      if (hit.flag === 0) return hit.value;
      if (hit.flag === 1 && hit.value >= beta) return hit.value;
      if (hit.flag === 2 && hit.value <= alpha) return hit.value;
    }
    const a0 = alpha;
    const b0 = beta;
    const maximizing = engine.currentPlayer(s) === me;
    let best = maximizing ? -1 : 2;
    let bestMove: M | null = null;
    const ms = engine.searchMoves ? engine.searchMoves(s) : engine.legalMoves(s);
    for (const m of ordered(s, ms, hit?.best ?? null)) {
      const v = search(engine.apply(s, m), depth - 1, alpha, beta, ply + 1);
      if (maximizing ? v > best : v < best) {
        best = v;
        bestMove = m;
      }
      if (maximizing) {
        if (best > alpha) alpha = best;
      } else if (best < beta) beta = best;
      if (alpha >= beta) break;
    }
    if (key !== null) {
      // Bounds are stored from `me`'s side: a fail-high for the maximizer is a lower bound, and so on.
      const flag: 0 | 1 | 2 = best <= a0 ? 2 : best >= b0 ? 1 : 0;
      tt.set(key, { depth, value: best, flag, best: bestMove });
    }
    return best;
  };

  const after = moves.map((m) => engine.apply(root, m));
  const rootValue = (i: number, depth: number) => search(after[i], depth, -1, 2, 1);

  if (moves.length === 1) return { move: moves[0], candidates: [{ move: moves[0], visits: 1, winRate: clamp(rootValue(0, Math.min(level.depth, 2))) }], iterations: 1 };

  // A forced reply (searchMoves narrowed it) still lists every legal move for the record.
  const forced = engine.searchMoves ? engine.searchMoves(root) : moves;
  const forcedKeys = new Set(forced.map(keyOf));

  // Iterative deepening: keep the last complete pass. Each pass searches the previous pass's best moves first.
  let values: number[] = [];
  let visits: number[] = [];
  let order = moves.map((_, i) => i);
  if (hooks.order) order.sort((a, b) => hooks.order!(root, moves[b]) - hooks.order!(root, moves[a]));
  const startDepth = level.nodes === undefined ? level.depth : Math.min(1, level.depth);
  for (let d = startDepth; d <= level.depth; d++) {
    const vs: number[] = new Array(moves.length);
    const ns: number[] = new Array(moves.length);
    for (const i of order) {
      const before = nodes;
      vs[i] = rootValue(i, d);
      ns[i] = nodes - before;
      // The first pass always finishes, so every move has a value.
      if (outOfBudget && values.length) break;
    }
    if (outOfBudget && values.length) break;
    values = vs;
    visits = ns;
    if (outOfBudget) break;
    order = order.slice().sort((a, b) => values[b] - values[a]);
    // A forced win needs no deeper look.
    if (values[order[0]] > 0.999) break;
  }

  const scored = moves.map((m, i) => ({
    move: m,
    winRate: values[i],
    visits: visits[i],
    key: values[i] + (rng() - 0.5) * 2 * level.noise + (forcedKeys.has(keyOf(m)) ? 0 : -10),
  }));
  scored.sort((a, b) => b.key - a.key);
  const [chosen, ...rest] = scored;
  rest.sort((a, b) => b.winRate - a.winRate);
  const candidates = [chosen, ...rest].map(({ move, visits, winRate }) => ({ move, visits, winRate: clamp(winRate) }));
  return { move: chosen.move, candidates, iterations: nodes };
}

const clamp = (x: number) => Math.min(1, Math.max(0, x));

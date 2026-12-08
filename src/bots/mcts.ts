import type { GameEngine, PlayerId } from "../core/game";
import { mulberry32, type Rng } from "../core/rng";

/**
 * Monte Carlo tree search (UCT) over any GameEngine.
 *
 * Skill comes from the search budget. Besides the chosen move, the search
 * reports every candidate it looked at with its visit count and estimated
 * win rate, which the explainer turns into "why it is smart" text.
 */

export interface BotLevel {
  id: string;
  name: string;
  /** Simulations per move. */
  iterations: number;
  /** Random playout length before falling back to the heuristic. */
  playoutDepth: number;
}

/** Budgets are placeholders to tune (see design doc). */
export const BOT_LEVELS: Record<string, BotLevel> = {
  beginner: { id: "beginner", name: "Beginner bot", iterations: 50, playoutDepth: 10 },
  club: { id: "club", name: "Club bot", iterations: 800, playoutDepth: 20 },
  expert: { id: "expert", name: "Expert bot", iterations: 4000, playoutDepth: 24 },
};

export interface Candidate<M> {
  move: M;
  visits: number;
  /** Estimated chance to win for the player making the move, 0..1. Draws count half. */
  winRate: number;
}

export interface SearchResult<M> {
  move: M;
  candidates: Candidate<M>[];
  iterations: number;
}

interface Node<S, M> {
  move: M | null;
  parent: Node<S, M> | null;
  /** Player who made `move` (the one whose wins this node counts). */
  mover: PlayerId;
  children: Node<S, M>[];
  untried: M[] | null;
  visits: number;
  wins: number;
}

const UCT_C = 1.2;

export function mctsSearch<S, M>(
  engine: GameEngine<S, M>,
  root: S,
  level: BotLevel,
  rng: Rng = mulberry32(1),
): SearchResult<M> {
  const moves = (s: S) => (engine.searchMoves ? engine.searchMoves(s) : engine.legalMoves(s));
  const rootMoves = moves(root);
  if (rootMoves.length === 0) throw new Error("No legal moves to search");
  const rootPlayer = engine.currentPlayer(root);
  const rootNode: Node<S, M> = {
    move: null,
    parent: null,
    mover: (1 - rootPlayer) as PlayerId,
    children: [],
    untried: shuffle(rootMoves.slice(), rng),
    visits: 0,
    wins: 0,
  };

  // Only one move: no need to search, but still report it.
  const iterations = rootMoves.length === 1 ? 1 : level.iterations;

  for (let i = 0; i < iterations; i++) {
    let node = rootNode;
    let state = root;

    // Selection
    while (node.untried !== null && node.untried.length === 0 && node.children.length > 0) {
      node = selectChild(node);
      state = engine.apply(state, node.move as M);
    }

    // Expansion
    if (node.untried === null) node.untried = engine.result(state) ? [] : shuffle(moves(state), rng);
    if (node.untried.length > 0) {
      const move = node.untried.pop()!;
      const mover = engine.currentPlayer(state);
      state = engine.apply(state, move);
      const child: Node<S, M> = {
        move,
        parent: node,
        mover,
        children: [],
        untried: null,
        visits: 0,
        wins: 0,
      };
      node.children.push(child);
      node = child;
    }

    // Playout: returns the value for player 0, in 0..1
    const value0 = playout(engine, state, level.playoutDepth, rng);

    // Backpropagation
    for (let n: Node<S, M> | null = node; n; n = n.parent) {
      n.visits++;
      n.wins += n.mover === 0 ? value0 : 1 - value0;
    }
  }

  const candidates = rootNode.children
    .map((c) => ({ move: c.move as M, visits: c.visits, winRate: c.visits ? c.wins / c.visits : 0 }))
    .sort((a, b) => b.visits - a.visits || b.winRate - a.winRate);
  return { move: candidates[0].move, candidates, iterations };
}

function selectChild<S, M>(node: Node<S, M>): Node<S, M> {
  const logN = Math.log(node.visits);
  let best = node.children[0];
  let bestScore = -Infinity;
  for (const c of node.children) {
    const score = c.wins / c.visits + UCT_C * Math.sqrt(logN / c.visits);
    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best;
}

function playout<S, M>(engine: GameEngine<S, M>, start: S, depth: number, rng: Rng): number {
  let state = start;
  for (let d = 0; d < depth; d++) {
    const result = engine.result(state);
    if (result) return result.winner === null ? 0.5 : result.winner === 0 ? 1 : 0;
    if (engine.playoutMove) {
      state = engine.apply(state, engine.playoutMove(state, rng));
      continue;
    }
    const moves = engine.legalMoves(state);
    state = engine.apply(state, moves[Math.floor(rng() * moves.length)]);
  }
  const result = engine.result(state);
  if (result) return result.winner === null ? 0.5 : result.winner === 0 ? 1 : 0;
  return engine.heuristic ? engine.heuristic(state, 0) : 0.5;
}

function shuffle<T>(arr: T[], rng: Rng): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

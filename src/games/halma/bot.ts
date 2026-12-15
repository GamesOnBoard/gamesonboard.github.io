import { mctsSearch, type BotLevel, type SearchResult } from "../../bots/mcts";
import type { PlayerId } from "../../core/game";
import type { Rng } from "../../core/rng";
import { CELLS, halmaEngine, rowsLeft, target, type HalmaMove, type HalmaState } from "./engine";

/**
 * Chinese Checkers bots: Monte Carlo tree search whose practice games run
 * long enough (two dozen moves) to show which hop ladders pay off later, not
 * only the next jump. Where a practice game stops, the position is scored as
 * a race that also charges for pegs left far behind and pegs not yet home
 * (each costs at least one more turn). We tried a few-moves-deep alpha-beta
 * search on the race count instead; it lost every test game to this, because
 * ladders pay off beyond its horizon.
 *
 * `nodes` caps the total practice-game moves per turn (iterations times
 * playout length), so a browser can run a shorter search for what-if lines.
 */
export interface HalmaLevel extends BotLevel {
  nodes: number;
}

export const HALMA_LEVELS: Record<string, HalmaLevel> = {
  beginner: { id: "beginner", name: "Beginner bot", iterations: 60, playoutDepth: 8, nodes: 480 },
  club: { id: "club", name: "Club bot", iterations: 700, playoutDepth: 16, nodes: 11200 },
  expert: { id: "expert", name: "Expert bot", iterations: 2500, playoutDepth: 24, nodes: 60000 },
};

const TARGETS = new Map<string, [Set<number>, Set<number>]>();
function targets(s: HalmaState): [Set<number>, Set<number>] {
  const k = JSON.stringify(s.options);
  let t = TARGETS.get(k);
  if (!t) {
    t = [new Set(target(0, s.options)), new Set(target(1, s.options))];
    TARGETS.set(k, t);
  }
  return t;
}

/** Turns still needed, roughly: rows left, plus stragglers and pegs not yet home. Lower is better. */
export function raceCost(s: HalmaState, p: PlayerId): number {
  const m = p === 0 ? 1 : 2;
  const tg = targets(s)[p];
  let sum = 0;
  let worst = 0;
  let outside = 0;
  for (let i = 0; i < CELLS.length; i++) {
    if (s.board[i] !== m) continue;
    const d = rowsLeft(p, i);
    sum += d;
    if (!tg.has(i)) {
      outside++;
      if (d > worst) worst = d;
    }
  }
  return sum + 0.5 * Math.max(0, worst - 6) + 0.6 * outside;
}

const engine = {
  ...halmaEngine,
  heuristic: (s: HalmaState, p: PlayerId) => {
    const foe = (1 - p) as PlayerId;
    const lead = raceCost(s, foe) - raceCost(s, p) + (s.toMove === p ? 2 : -2);
    return 1 / (1 + Math.exp(-lead / 5));
  },
};

export function halmaSearch(state: HalmaState, level: HalmaLevel, rng: Rng): SearchResult<HalmaMove> {
  const cap = Math.floor((level.nodes ?? Infinity) / Math.max(1, level.playoutDepth));
  const iterations = Math.max(20, Math.min(level.iterations, cap));
  return mctsSearch(engine, state, { ...level, iterations }, rng);
}

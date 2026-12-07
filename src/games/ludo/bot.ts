import type { BotLevel, SearchResult } from "../../bots/mcts";
import type { Rng } from "../../core/rng";
import { applyMove, legalMovesInfo, relativeValue, type LudoMove, type LudoState } from "./engine";

/**
 * Ludo bots. Each play is judged by the resulting position (progress, safety,
 * rivals sent home). Club and Expert also look one roll ahead: for each of
 * the six numbers the next player might roll, they assume that player makes
 * their best move, and average. Beginner adds noise, so it makes human slips.
 */
export interface LudoLevel extends BotLevel {
  lookahead: boolean;
  noise: number;
}

export const LUDO_LEVELS: Record<string, LudoLevel> = {
  beginner: { id: "beginner", name: "Beginner bot", iterations: 0, playoutDepth: 0, lookahead: false, noise: 0.06 },
  club: { id: "club", name: "Club bot", iterations: 0, playoutDepth: 0, lookahead: false, noise: 0.005 },
  expert: { id: "expert", name: "Expert bot", iterations: 0, playoutDepth: 0, lookahead: true, noise: 0 },
};

function bestFor(s: LudoState, seat: number): LudoState {
  const moves = legalMovesInfo(s).moves;
  let best = applyMove(s, moves[0]);
  let bestV = relativeValue(best, seat);
  for (let i = 1; i < moves.length; i++) {
    const a = applyMove(s, moves[i]);
    const v = relativeValue(a, seat);
    if (v > bestV) {
      bestV = v;
      best = a;
    }
  }
  return best;
}

export function ludoSearch(s: LudoState, level: LudoLevel, rng: Rng): SearchResult<LudoMove> {
  const seat = s.toMove;
  const moves = legalMovesInfo(s).moves;
  if (moves.length === 1) return { move: moves[0], candidates: [{ move: moves[0], visits: 0, winRate: relativeValue(applyMove(s, moves[0]), seat) }], iterations: 0 };
  const scored = moves.map((m) => {
    const after = applyMove(s, m);
    let value = relativeValue(after, seat);
    if (level.lookahead) {
      let total = 0;
      for (let d = 1; d <= 6; d++) total += relativeValue(bestFor({ ...after, die: d }, after.toMove), seat);
      value = total / 6;
    }
    return { move: m, visits: level.lookahead ? 7 : 1, winRate: value, key: value + (rng() - 0.5) * 2 * level.noise };
  });
  scored.sort((a, b) => b.key - a.key);
  const [chosen, ...rest] = scored;
  rest.sort((a, b) => b.winRate - a.winRate);
  const candidates = [chosen, ...rest].map(({ move, visits, winRate }) => ({ move, visits, winRate }));
  return { move: chosen.move, candidates, iterations: moves.length };
}

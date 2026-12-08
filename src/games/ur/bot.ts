import type { BotLevel, SearchResult } from "../../bots/mcts";
import type { Rng } from "../../core/rng";
import { applyMove, gameResult, legalMoves, ROLL_P, winChance, type UrMove, type UrState } from "./engine";

/**
 * Ur bots judge each play by the position it leaves (race count, danger,
 * the middle rosette). Expert also looks one roll ahead: for each of the
 * five possible rolls, whoever moves next makes their best play, and the
 * results are averaged by how likely each roll is. Weaker bots add noise.
 */
export interface UrLevel extends BotLevel {
  lookahead: boolean;
  noise: number;
}

export const UR_LEVELS: Record<string, UrLevel> = {
  beginner: { id: "beginner", name: "Beginner bot", iterations: 0, playoutDepth: 0, lookahead: false, noise: 0.08 },
  club: { id: "club", name: "Club bot", iterations: 0, playoutDepth: 0, lookahead: false, noise: 0.01 },
  expert: { id: "expert", name: "Expert bot", iterations: 0, playoutDepth: 0, lookahead: true, noise: 0 },
};

/** Value for `seat` after the next player rolls and plays their best. */
function nextRollValue(s: UrState, seat: number): number {
  if (gameResult(s)) return winChance(s, seat);
  let total = 0;
  for (let roll = 0; roll <= 4; roll++) {
    const t = { ...s, roll };
    const mover = t.toMove;
    let best = -1;
    let forSeat = 0;
    for (const m of legalMoves(t)) {
      const a = applyMove(t, m);
      const v = winChance(a, mover);
      if (v > best) {
        best = v;
        forSeat = mover === seat ? v : 1 - v;
      }
    }
    total += ROLL_P[roll] * forSeat;
  }
  return total;
}

export function urSearch(s: UrState, level: UrLevel, rng: Rng): SearchResult<UrMove> {
  const seat = s.toMove;
  const moves = legalMoves(s);
  const scored = moves.map((m) => {
    const after = applyMove(s, m);
    const value = level.lookahead && moves.length > 1 ? nextRollValue(after, seat) : winChance(after, seat);
    return { move: m, visits: level.lookahead ? 6 : 1, winRate: value, key: value + (rng() - 0.5) * 2 * level.noise };
  });
  scored.sort((a, b) => b.key - a.key);
  const [chosen, ...rest] = scored;
  rest.sort((a, b) => b.winRate - a.winRate);
  const candidates = [chosen, ...rest].map(({ move, visits, winRate }) => ({ move, visits, winRate }));
  return { move: chosen.move, candidates, iterations: moves.length };
}

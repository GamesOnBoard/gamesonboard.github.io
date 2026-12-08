import type { BotLevel, SearchResult } from "../../bots/mcts";
import type { Rng } from "../../core/rng";
import { applyMove, fits, gameResult, isDouble, legalMoves, matchChance, pipsOf, TILES, type DominoMove, type DominoState } from "./engine";

/**
 * Dominoes bots. The opponent's tiles are hidden, so for each move a bot
 * deals the tiles it cannot see at random (keeping numbers the opponent has
 * shown it lacks out of their hand), plays the hand out with simple rules,
 * and averages its chance to win the match afterwards.
 */
export interface DominoLevel extends BotLevel {
  /** Random deals per candidate move. */
  samples: number;
  /** Random error added to each estimate. */
  noise: number;
}

export const DOMINO_LEVELS: Record<string, DominoLevel> = {
  beginner: { id: "beginner", name: "Beginner bot", iterations: 0, playoutDepth: 0, samples: 3, noise: 0.1 },
  club: { id: "club", name: "Club bot", iterations: 0, playoutDepth: 0, samples: 24, noise: 0.01 },
  expert: { id: "expert", name: "Expert bot", iterations: 0, playoutDepth: 0, samples: 150, noise: 0 },
};

/** Rollout policy: play the heaviest tile, doubles first; else draw or pass. */
function policy(s: DominoState): DominoMove {
  const moves = legalMoves(s);
  if (moves.length === 1) return moves[0];
  let best = moves[0];
  let bestV = -1;
  for (const m of moves) {
    if (m.kind !== "play") continue;
    const v = pipsOf(m.tile) + (isDouble(m.tile) ? 6 : 0);
    if (v > bestV) {
      bestV = v;
      best = m;
    }
  }
  return best;
}

/** Deal the unseen tiles: the opponent's hand gets tiles without numbers it is known to lack. */
function sampleWorld(s: DominoState, me: number, rng: Rng): DominoState {
  const foe = 1 - me;
  const unseen = [...s.hands[foe], ...s.stock];
  for (let i = unseen.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [unseen[i], unseen[j]] = [unseen[j], unseen[i]];
  }
  const lacks = s.voids[foe];
  const ok = (t: number) => !((lacks >> TILES[t][0]) & 1) && !((lacks >> TILES[t][1]) & 1);
  const need = s.hands[foe].length;
  const foeHand: number[] = [];
  const rest: number[] = [];
  for (const t of unseen) (foeHand.length < need && ok(t) ? foeHand : rest).push(t);
  while (foeHand.length < need) foeHand.push(rest.shift()!);
  const hands = s.hands.slice();
  hands[foe] = foeHand.sort((a, b) => a - b);
  return { ...s, hands, stock: rest };
}

/** Plays the current hand to its end with the rollout policy. */
function rollout(s: DominoState, hand: number): DominoState {
  let t = s;
  while (t.hand === hand && !gameResult(t)) t = applyMove(t, policy(t));
  return t;
}

export function dominoSearch(s: DominoState, level: DominoLevel, rng: Rng): SearchResult<DominoMove> {
  const me = s.toMove;
  const moves = legalMoves(s);
  if (moves.length === 1) {
    let total = 0;
    const k = 8;
    for (let i = 0; i < k; i++) total += matchChance(rollout(applyMove(sampleWorld(s, me, rng), moves[0]), s.hand), me);
    return { move: moves[0], candidates: [{ move: moves[0], visits: k, winRate: total / k }], iterations: k };
  }
  const sums = moves.map(() => 0);
  for (let k = 0; k < level.samples; k++) {
    const world = sampleWorld(s, me, rng);
    moves.forEach((m, i) => (sums[i] += matchChance(rollout(applyMove(world, m), s.hand), me)));
  }
  const scored = moves.map((m, i) => {
    const winRate = sums[i] / level.samples;
    return { move: m, winRate, visits: level.samples, key: winRate + (rng() - 0.5) * 2 * level.noise };
  });
  scored.sort((a, b) => b.key - a.key);
  const [chosen, ...rest] = scored;
  rest.sort((a, b) => b.winRate - a.winRate);
  const candidates = [chosen, ...rest].map(({ move, visits, winRate }) => ({ move, visits, winRate }));
  return { move: chosen.move, candidates, iterations: level.samples * moves.length };
}

export { fits };

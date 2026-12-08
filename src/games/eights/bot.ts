import type { BotLevel, SearchResult } from "../../bots/mcts";
import type { Rng } from "../../core/rng";
import { applyMove, cardValue, gameResult, isEight, legalMoves, matchChance, suitOf, type EightsMove, type EightsState } from "./engine";

/**
 * Crazy Eights bots. The opponent's hand and the stock are hidden, so for
 * each move a bot shuffles the unseen cards into a random opponent hand and
 * stock, plays the hand out with simple rules, and averages its chance to win
 * the match afterwards.
 */
export interface EightsLevel extends BotLevel {
  samples: number;
  noise: number;
}

export const EIGHTS_LEVELS: Record<string, EightsLevel> = {
  beginner: { id: "beginner", name: "Beginner bot", iterations: 0, playoutDepth: 0, samples: 3, noise: 0.1 },
  club: { id: "club", name: "Club bot", iterations: 0, playoutDepth: 0, samples: 20, noise: 0.01 },
  expert: { id: "expert", name: "Expert bot", iterations: 0, playoutDepth: 0, samples: 80, noise: 0 },
};

/** Rollout policy: keep eights for last, shed high cards in your longest suit, name your longest suit. */
function policy(s: EightsState): EightsMove {
  const moves = legalMoves(s);
  if (moves.length === 1) return moves[0];
  const hand = s.hands[s.toMove];
  const bySuit = [0, 0, 0, 0];
  for (const c of hand) if (!isEight(c)) bySuit[suitOf(c)]++;
  let best = moves[0];
  let bestV = -Infinity;
  for (const m of moves) {
    if (m.kind !== "play") continue;
    let v = isEight(m.card) ? -100 + bySuit[m.suit] * 5 : cardValue(m.card) + bySuit[suitOf(m.card)] * 3;
    if (hand.length === 1) v += 1000;
    if (v > bestV) {
      bestV = v;
      best = m;
    }
  }
  return best;
}

function sampleWorld(s: EightsState, me: number, rng: Rng): EightsState {
  const foe = 1 - me;
  const unseen = [...s.hands[foe], ...s.stock];
  for (let i = unseen.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [unseen[i], unseen[j]] = [unseen[j], unseen[i]];
  }
  const n = s.hands[foe].length;
  const hands = s.hands.slice();
  hands[foe] = unseen.slice(0, n).sort((a, b) => a - b);
  return { ...s, hands, stock: unseen.slice(n) };
}

function rollout(s: EightsState, hand: number): EightsState {
  let t = s;
  let guard = 0;
  while (t.hand === hand && !gameResult(t) && guard++ < 400) t = applyMove(t, policy(t));
  return t;
}

const key = (m: EightsMove) => (m.kind === "play" ? `${m.card}:${m.suit}` : m.kind);

export function eightsSearch(s: EightsState, level: EightsLevel, rng: Rng): SearchResult<EightsMove> {
  const me = s.toMove;
  const moves = legalMoves(s);
  const samples = moves.length === 1 ? 6 : level.samples;
  const sums = moves.map(() => 0);
  for (let k = 0; k < samples; k++) {
    const world = sampleWorld(s, me, rng);
    moves.forEach((m, i) => (sums[i] += matchChance(rollout(applyMove(world, m), s.hand), me)));
  }
  const scored = moves.map((m, i) => ({ move: m, winRate: sums[i] / samples, visits: samples, key: sums[i] / samples + (rng() - 0.5) * 2 * level.noise }));
  scored.sort((a, b) => b.key - a.key || key(a.move).localeCompare(key(b.move)));
  const [chosen, ...rest] = scored;
  rest.sort((a, b) => b.winRate - a.winRate);
  return { move: chosen.move, candidates: [chosen, ...rest].map(({ move, visits, winRate }) => ({ move, visits, winRate })), iterations: samples * moves.length };
}

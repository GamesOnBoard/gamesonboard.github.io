import type { BotLevel, SearchResult } from "../../bots/mcts";
import type { Rng } from "../../core/rng";
import { bestMelds, canKnock, cardValue, deadwoodOf, legalMoves, rankOf, suitOf, type GinMove, type GinState } from "./engine";

/**
 * Gin Rummy bots. They play by rules of thumb rather than search: take the
 * upcard only when it fits a meld or clearly cuts deadwood, discard the card
 * whose loss leaves the least deadwood (the expert also keeps cards that
 * could still grow into melds, and avoids feeding the opponent), and knock
 * as soon as it is safe enough.
 */
export interface GinLevel extends BotLevel {
  /** Weight on a card's chances of joining a future meld. */
  potential: number;
  /** Weight on not discarding cards the opponent seems to collect. */
  defence: number;
  /** Random error on each discard estimate, in deadwood points. */
  noise: number;
  /** Knock only with at most this much deadwood (10 = whenever allowed). */
  knockAt: number;
}

export const GIN_LEVELS: Record<string, GinLevel> = {
  beginner: { id: "beginner", name: "Beginner bot", iterations: 0, playoutDepth: 0, potential: 0, defence: 0, noise: 6, knockAt: 10 },
  club: { id: "club", name: "Club bot", iterations: 0, playoutDepth: 0, potential: 0, defence: 0, noise: 2, knockAt: 10 },
  expert: { id: "expert", name: "Expert bot", iterations: 0, playoutDepth: 0, potential: 1.5, defence: 1, noise: 0, knockAt: 10 },
};

/** Cards the mover cannot see: not in its hand and not in the discard pile. */
function unseenCount(s: GinState, c: number): number {
  return s.hands[s.toMove].includes(c) || s.discard.includes(c) ? 0 : 1;
}

/** How many ways a loose card could still join a meld with one more card. */
function potential(s: GinState, hand: number[], c: number): number {
  let n = 0;
  const r = rankOf(c);
  const su = suitOf(c);
  const sameRank = hand.filter((x) => x !== c && rankOf(x) === r).length;
  if (sameRank >= 1) for (let k = 0; k < 4; k++) n += unseenCount(s, k * 13 + r) * 0.5;
  for (const d of [-2, -1, 1, 2]) {
    const rr = r + d;
    if (rr < 0 || rr > 12) continue;
    if (hand.includes(su * 13 + rr)) {
      const gap = Math.abs(d) === 1 ? [r - 1 - (d > 0 ? 0 : 1), r + 1 + (d > 0 ? 1 : 0)] : [r + d / 2];
      for (const g of gap) if (g >= 0 && g <= 12) n += unseenCount(s, su * 13 + g) * 0.5;
    }
  }
  return n;
}

/** Ranks and suit neighbours the opponent picked up from the discard pile this hand. */
function danger(c: number, picked: number[]): number {
  let d = 0;
  for (const p of picked) {
    if (rankOf(p) === rankOf(c)) d += 1;
    if (suitOf(p) === suitOf(c) && Math.abs(rankOf(p) - rankOf(c)) <= 2) d += 1;
  }
  return d;
}

export interface GinCandidate {
  move: GinMove;
  /** Deadwood left after this move (for discards), or after the best discard (for draws). */
  deadwood: number;
  score: number;
}

export function ginSearch(s: GinState, level: GinLevel, rng: Rng, picked: number[] = []): SearchResult<GinMove> & { options: GinCandidate[] } {
  const hand = s.hands[s.toMove];
  if (s.phase === "draw") {
    const up = s.discard[s.discard.length - 1];
    const now = deadwoodOf(hand);
    // Best deadwood after taking the upcard and throwing something else.
    let withUp = Infinity;
    for (const c of hand) withUp = Math.min(withUp, deadwoodOf([...hand, up].filter((x) => x !== c)));
    const inMeld = bestMelds([...hand, up]).melds.some((m) => m.includes(up));
    const take = up !== undefined && (inMeld || withUp <= now - 6 + (level.noise > 3 ? 3 : 0));
    const stock: GinCandidate = { move: { kind: "draw", from: "stock" }, deadwood: now, score: 0 };
    const disc: GinCandidate = { move: { kind: "draw", from: "discard" }, deadwood: withUp, score: take ? 1 : -1 };
    const opts = take ? [disc, stock] : [stock, disc];
    return { move: opts[0].move, candidates: opts.map((o) => ({ move: o.move, visits: 0, winRate: 0 })), iterations: 1, options: opts };
  }
  const legal = legalMoves(s).filter((m) => m.kind === "discard") as Array<Extract<GinMove, { kind: "discard" }>>;
  const scored: GinCandidate[] = [];
  for (const m of legal) {
    const rest = hand.filter((c) => c !== m.card);
    const dw = deadwoodOf(rest);
    if (m.knock) {
      if (dw > level.knockAt && dw !== 0) continue;
      scored.push({ move: m, deadwood: dw, score: 1000 - dw * 10 });
      continue;
    }
    const keepValue = bestMelds(rest).loose.reduce((a, c) => a + level.potential * potential(s, rest, c), 0);
    const score = -dw + keepValue - level.defence * danger(m.card, picked) + cardValue(m.card) * 0.05 + (rng() - 0.5) * 2 * level.noise;
    scored.push({ move: m, deadwood: dw, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return { move: scored[0].move, candidates: scored.map((o) => ({ move: o.move, visits: 0, winRate: 0 })), iterations: scored.length, options: scored };
}

export { canKnock };

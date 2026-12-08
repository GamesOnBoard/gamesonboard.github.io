import type { BotLevel, SearchResult } from "../../bots/mcts";
import type { Rng } from "../../core/rng";
import { applyMove, legalCards, partnerOf, rankOf, scoreHand, SPADE, suitOf, teamOf, trickWinner, type SpadesMove, type SpadesState } from "./engine";

/**
 * Spades bots. Bids come from a hand count (high cards and spade length).
 * For play, a bot deals the cards it cannot see at random (respecting suits
 * players have shown they lack), plays the hand out with simple partnership
 * rules, and picks the card with the best average score for its team.
 */
export interface SpadesLevel extends BotLevel {
  samples: number;
  /** Random error added to each estimate, in points; and to the bid count, in tricks. */
  noise: number;
}

export const SPADES_LEVELS: Record<string, SpadesLevel> = {
  beginner: { id: "beginner", name: "Beginner bot", iterations: 0, playoutDepth: 0, samples: 4, noise: 12 },
  club: { id: "club", name: "Club bot", iterations: 0, playoutDepth: 0, samples: 20, noise: 1 },
  expert: { id: "expert", name: "Expert bot", iterations: 0, playoutDepth: 0, samples: 60, noise: 0 },
};

/** Tricks a hand should take, by a common rule-of-thumb count. */
export function handCount(hand: number[]): number {
  let t = 0;
  const bySuit = [0, 1, 2, 3].map((s) => hand.filter((c) => suitOf(c) === s));
  const spades = bySuit[SPADE];
  for (let s = 0; s < 3; s++) {
    const cs = bySuit[s];
    const ranks = cs.map(rankOf);
    if (ranks.includes(12)) t += cs.length <= 5 ? 1 : 0.7;
    if (ranks.includes(11) && cs.length >= 2) t += cs.length <= 4 ? 0.75 : 0.4;
    if (ranks.includes(10) && cs.length >= 3 && cs.length <= 4) t += 0.3;
    // Short suits let spades ruff.
    if (spades.length >= 3 && cs.length <= 1) t += cs.length === 0 ? 1 : 0.6;
  }
  for (const c of spades) {
    const r = rankOf(c);
    if (r === 12) t += 1;
    else if (r === 11) t += 0.85;
    else if (r === 10) t += spades.length >= 3 ? 0.6 : 0.3;
  }
  t += Math.max(0, spades.length - 3) * 0.8;
  return t;
}

export function chooseBid(s: SpadesState, rng: Rng, level: SpadesLevel): number {
  const hand = s.hands[s.toMove];
  const est = handCount(hand) + (rng() - 0.5) * (level.noise > 2 ? 2 : 0);
  const highSpade = hand.some((c) => suitOf(c) === SPADE && rankOf(c) >= 9);
  const aces = hand.filter((c) => rankOf(c) >= 11).length;
  const partnerBid = s.bids[partnerOf(s.toMove)];
  if (s.options.nil && est < 1.2 && !highSpade && aces === 0 && partnerBid !== 0) return 0;
  return Math.max(1, Math.min(13, Math.round(est)));
}

function winningCard(s: SpadesState): { seat: number; card: number } | null {
  if (!s.trick.length) return null;
  const w = trickWinner(s.trick);
  return s.trick.find((t) => t.seat === w)!;
}

const beats = (a: number, b: number) => (suitOf(a) === suitOf(b) ? a > b : suitOf(a) === SPADE);

/** Simple rollout policy for partnership play. */
function policy(s: SpadesState): number {
  const legal = legalCards(s);
  if (legal.length === 1) return legal[0];
  const me = s.toMove;
  const nil = s.bids[me] === 0;
  const low = (cs: number[]) => cs.reduce((a, b) => (rankOf(b) < rankOf(a) ? b : a));
  const high = (cs: number[]) => cs.reduce((a, b) => (rankOf(b) > rankOf(a) ? b : a));
  if (s.trick.length === 0) {
    if (nil) return low(legal);
    const aces = legal.filter((c) => rankOf(c) === 12 && suitOf(c) !== SPADE);
    if (aces.length) return aces[0];
    const side = legal.filter((c) => suitOf(c) !== SPADE);
    return low(side.length ? side : legal);
  }
  const win = winningCard(s)!;
  const winners = legal.filter((c) => beats(c, win.card));
  const losers = legal.filter((c) => !beats(c, win.card));
  if (nil) return losers.length ? high(losers) : low(legal);
  const partnerWinning = win.seat === partnerOf(me) && s.bids[partnerOf(me)] !== 0;
  if (partnerWinning) return losers.length ? low(losers) : low(legal);
  if (winners.length) {
    // Last to play: take it as cheaply as possible; otherwise play the lowest winner.
    return low(winners.filter((c) => suitOf(c) === suitOf(winners[0])).length ? winners : legal);
  }
  return low(legal);
}

function voids(s: SpadesState): boolean[][] {
  const v = [0, 1, 2, 3].map(() => [false, false, false, false]);
  for (const cards of [...s.tricks.map((t) => t.cards), s.trick]) {
    if (!cards.length) continue;
    const led = suitOf(cards[0].card);
    for (const t of cards) if (suitOf(t.card) !== led) v[t.seat][led] = true;
  }
  return v;
}

function sampleWorld(s: SpadesState, me: number, rng: Rng, v: boolean[][]): number[][] {
  const unseen: number[] = [];
  for (let i = 0; i < 4; i++) if (i !== me) unseen.push(...s.hands[i]);
  for (let attempt = 0; attempt < 20; attempt++) {
    const pool = unseen.slice();
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const hands = s.hands.map((h, i) => (i === me ? h.slice() : ([] as number[])));
    let ok = true;
    const order = [0, 1, 2, 3].filter((i) => i !== me).sort((a, b) => v[b].filter(Boolean).length - v[a].filter(Boolean).length);
    for (const i of order) {
      for (let k = 0; k < s.hands[i].length; k++) {
        const idx = pool.findIndex((c) => !v[i][suitOf(c)]);
        if (idx < 0) {
          ok = false;
          hands[i].push(pool.pop()!);
        } else hands[i].push(pool.splice(idx, 1)[0]);
      }
    }
    if (ok || attempt === 19) return hands;
  }
  return s.hands;
}

/** Points per team for the rest of this hand, from a rollout. */
function rollout(s: SpadesState): number[] {
  let t = s;
  while (t.hands[0].length > 0 || t.trick.length > 0) {
    if (t.phase !== "play") break;
    const next = applyMove(t, { kind: "play", card: policy(t) });
    if (next.hand !== t.hand || next.toMove === -1) return next.lastHand!.points;
    t = next;
  }
  return scoreHand(t.options, t.bids as number[], t.won, t.bags).score.points;
}

export interface SpadesCandidate {
  move: SpadesMove;
  /** Expected points per team this hand. */
  expected: number[];
}

export function spadesSearch(s: SpadesState, level: SpadesLevel, rng: Rng): SearchResult<SpadesMove> & { expected: SpadesCandidate[] } {
  const me = s.toMove;
  if (s.phase === "bid") {
    const move: SpadesMove = { kind: "bid", n: chooseBid(s, rng, level) };
    return { move, candidates: [{ move, visits: 0, winRate: 0 }], iterations: 0, expected: [] };
  }
  const legal = legalCards(s);
  const v = voids(s);
  const samples = legal.length === 1 ? 4 : level.samples;
  const sums = legal.map(() => [0, 0]);
  for (let k = 0; k < samples; k++) {
    const world = { ...s, hands: sampleWorld(s, me, rng, v) };
    legal.forEach((card, i) => {
      const pts = rollout(applyMove(world, { kind: "play", card }));
      sums[i][0] += pts[0];
      sums[i][1] += pts[1];
    });
  }
  const team = teamOf(me);
  const scored = legal.map((card, i) => {
    const expected = sums[i].map((x) => x / samples);
    return { card, expected, key: expected[team] - expected[1 - team] + (rng() - 0.5) * 2 * level.noise };
  });
  scored.sort((a, b) => b.key - a.key);
  const expected = scored.map((x) => ({ move: { kind: "play" as const, card: x.card }, expected: x.expected }));
  return { move: expected[0].move, candidates: expected.map((x) => ({ move: x.move, visits: samples, winRate: 0 })), iterations: samples * legal.length, expected };
}

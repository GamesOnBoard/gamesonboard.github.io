import type { BotLevel, SearchResult } from "../../bots/mcts";
import type { Rng } from "../../core/rng";
import { applyMove, isPenalty, JD, legalCards, passTarget, QS, rankOf, suitOf, trickWinner, type HeartsMove, type HeartsState } from "./engine";

/**
 * Hearts bots. Cards are hidden, so for each card it could play, a bot deals
 * the cards it cannot see at random (respecting suits other players have
 * shown they lack), plays the rest of the hand out with simple rules, and
 * averages the points it takes. More deals means a sharper estimate.
 * Passing uses fixed rules of thumb.
 */
export interface HeartsLevel extends BotLevel {
  /** Random deals per candidate card. */
  samples: number;
  /** Random error added to each estimate, in points. */
  noise: number;
}

export const HEARTS_LEVELS: Record<string, HeartsLevel> = {
  beginner: { id: "beginner", name: "Beginner bot", iterations: 0, playoutDepth: 0, samples: 4, noise: 2.5 },
  club: { id: "club", name: "Club bot", iterations: 0, playoutDepth: 0, samples: 24, noise: 0.3 },
  expert: { id: "expert", name: "Expert bot", iterations: 0, playoutDepth: 0, samples: 80, noise: 0 },
};

/** How much a seat wants to get rid of a card when passing. */
function passDanger(hand: number[], c: number): number {
  const suit = suitOf(c);
  const r = rankOf(c);
  const count = hand.filter((x) => suitOf(x) === suit).length;
  const spades = hand.filter((x) => suitOf(x) === 2);
  const lowSpades = spades.filter((x) => rankOf(x) < 10).length;
  if (c === QS) return lowSpades >= 4 ? 4 : 30;
  if (suit === 2 && r > 10) return hand.includes(QS) || lowSpades < 3 ? 20 + r : 2;
  let d = r;
  if (suit === 3) d += 4;
  if (count <= 2 && suit !== 2) d += 6; // emptying a short suit lets you discard later
  if (c === JD) d -= 20;
  return d;
}

export function choosePass(s: HeartsState, rng: Rng, level: HeartsLevel): number[] {
  const hand = s.hands[s.toMove];
  return hand
    .map((c) => ({ c, v: passDanger(hand, c) + (rng() - 0.5) * level.noise * 4 }))
    .sort((a, b) => b.v - a.v)
    .slice(0, 3)
    .map((x) => x.c);
}

/** Simple rollout policy: duck when you can, dump trouble when you can't follow. */
function policy(s: HeartsState): number {
  const legal = legalCards(s);
  if (legal.length === 1) return legal[0];
  if (s.trick.length === 0) {
    // Lead the lowest card, avoiding spades while the Q♠ could hurt you.
    const ok = legal.filter((c) => !(suitOf(c) === 2 && rankOf(c) >= 10));
    const pool = ok.length ? ok : legal;
    return pool.reduce((a, b) => (rankOf(b) < rankOf(a) ? b : a));
  }
  const led = suitOf(s.trick[0].card);
  const following = suitOf(legal[0]) === led;
  if (!following) {
    if (legal.includes(QS)) return QS;
    const hearts = legal.filter((c) => suitOf(c) === 3);
    const pool = hearts.length ? hearts : legal;
    return pool.reduce((a, b) => (rankOf(b) > rankOf(a) ? b : a));
  }
  const high = s.trick.filter((t) => suitOf(t.card) === led).reduce((a, t) => Math.max(a, t.card), -1);
  const under = legal.filter((c) => c < high && c !== QS);
  if (under.length) return under.reduce((a, b) => (b > a ? b : a));
  const last = s.trick.length === 3;
  const points = s.trick.some((t) => isPenalty(t.card));
  const safe = legal.filter((c) => c !== QS);
  const pool = safe.length ? safe : legal;
  if (last && !points) return pool.reduce((a, b) => (b > a ? b : a));
  return pool.reduce((a, b) => (b < a ? b : a));
}

/** Suits each seat has shown it lacks this hand. */
function voids(s: HeartsState): boolean[][] {
  const v = [0, 1, 2, 3].map(() => [false, false, false, false]);
  const all = [...s.tricks.map((t) => t.cards), s.trick];
  for (const cards of all) {
    if (!cards.length) continue;
    const led = suitOf(cards[0].card);
    for (const t of cards) if (suitOf(t.card) !== led) v[t.seat][led] = true;
  }
  return v;
}

/** Deal the cards `me` cannot see to the other seats at random. */
function sampleWorld(s: HeartsState, me: number, rng: Rng, v: boolean[][]): number[][] {
  // Cards I passed are known to sit with the receiver (unless played since).
  const passedTo = s.passing[me] ? passTarget(me, s.hand) : -1;
  const unseen: number[] = [];
  for (let i = 0; i < 4; i++) if (i !== me) for (const c of s.hands[i]) unseen.push(c);
  for (let attempt = 0; attempt < 20; attempt++) {
    const hands = s.hands.map((h, i) => (i === me ? h.slice() : [] as number[]));
    const pool: number[] = [];
    for (const c of unseen) {
      if (passedTo >= 0 && s.passing[me]!.includes(c) && s.hands[passedTo].includes(c)) hands[passedTo].push(c);
      else pool.push(c);
    }
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    let ok = true;
    // Most constrained seats first.
    const order = [0, 1, 2, 3].filter((i) => i !== me).sort((a, b) => v[b].filter(Boolean).length - v[a].filter(Boolean).length);
    for (const i of order) {
      const need = s.hands[i].length - hands[i].length;
      for (let k = 0; k < need; k++) {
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

/** Plays the hand numbered `hand` to its end and returns each seat's points for it. */
function rollout(s: HeartsState, hand: number): number[] {
  let t = s;
  for (;;) {
    if (t.hand !== hand || t.toMove === -1) return t.lastHand!.points;
    t = applyMove(t, { kind: "play", card: policy(t) });
  }
}

export interface HeartsCandidate {
  move: HeartsMove;
  /** Expected points for every seat this hand. */
  expected: number[];
}

export function heartsSearch(s: HeartsState, level: HeartsLevel, rng: Rng): SearchResult<HeartsMove> & { expected: HeartsCandidate[] } {
  const me = s.toMove;
  if (s.phase === "pass") {
    const cards = choosePass(s, rng, level);
    const move: HeartsMove = { kind: "pass", cards };
    return { move, candidates: [{ move, visits: 0, winRate: 0 }], iterations: 0, expected: [] };
  }
  const legal = legalCards(s);
  const v = voids(s);
  const samples = legal.length === 1 ? 6 : level.samples;
  const sums = legal.map(() => [0, 0, 0, 0]);
  for (let k = 0; k < samples; k++) {
    const world = { ...s, hands: sampleWorld(s, me, rng, v) };
    legal.forEach((card, i) => {
      const pts = rollout(applyMove(world, { kind: "play", card }), s.hand);
      for (let q = 0; q < 4; q++) sums[i][q] += pts[q];
    });
  }
  const scored = legal.map((card, i) => {
    const expected = sums[i].map((x) => x / samples);
    return { card, expected, key: expected[me] + (rng() - 0.5) * 2 * level.noise };
  });
  scored.sort((a, b) => a.key - b.key);
  const expected = scored.map((x) => ({ move: { kind: "play" as const, card: x.card }, expected: x.expected }));
  return {
    move: expected[0].move,
    candidates: expected.map((x) => ({ move: x.move, visits: samples, winRate: 0 })),
    iterations: samples * legal.length,
    expected,
  };
}

export { trickWinner };

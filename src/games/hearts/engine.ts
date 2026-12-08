import type { GameResult } from "../../core/game";
import { mulberry32 } from "../../core/rng";
import type { HeartsOptions } from "./options";

/**
 * Cards are 0..51: suit * 13 + rank, rank 0 = 2 up to 12 = ace.
 * Suits: 0 clubs, 1 diamonds, 2 spades, 3 hearts.
 * Seats in playing order (clockwise): 0 South, 1 West, 2 North, 3 East.
 * The player to a seat's left is the next seat in order.
 */
export interface HeartsState {
  options: HeartsOptions;
  seed: number;
  hand: number;
  hands: number[][];
  phase: "pass" | "play";
  /** Cards each seat has chosen to pass this hand (null until chosen). */
  passing: Array<number[] | null>;
  /** Cards each seat received in this hand's pass. */
  received: number[][];
  trick: Array<{ seat: number; card: number }>;
  /** Every finished trick of this hand, in order. */
  tricks: Array<{ cards: Array<{ seat: number; card: number }>; winner: number }>;
  toMove: number;
  heartsBroken: boolean;
  /** Penalty cards taken this hand per seat. */
  taken: number[][];
  scores: number[];
  ply: number;
  /** Score changes from the most recent finished hand (for the viewer). */
  lastHand: { points: number[]; moon: number } | null;
}

export type HeartsMove = { kind: "pass"; cards: number[] } | { kind: "play"; card: number };

export const PLAYER_NAMES = ["South", "West", "North", "East"] as const;
export const SUITS = ["♣", "♦", "♠", "♥"] as const;
export const SUIT_NAMES = ["clubs", "diamonds", "spades", "hearts"] as const;
const RANKS = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"];
export const QS = 2 * 13 + 10;
export const JD = 1 * 13 + 9;
export const TWO_CLUBS = 0;
export const MAX_HANDS = 40;

export const suitOf = (c: number) => Math.floor(c / 13);
export const rankOf = (c: number) => c % 13;
export const cardName = (c: number) => RANKS[rankOf(c)] + SUITS[suitOf(c)];
export const isPenalty = (c: number) => suitOf(c) === 3 || c === QS;
export const cardPoints = (c: number) => (suitOf(c) === 3 ? 1 : c === QS ? 13 : 0);

/** 0 left, 1 right, 2 across, 3 hold. */
export const passDir = (hand: number) => hand % 4;
export const DIR_NAMES = ["left", "right", "across", "hold"] as const;
export function passTarget(seat: number, hand: number): number {
  const d = passDir(hand);
  return (seat + (d === 0 ? 1 : d === 1 ? 3 : 2)) % 4;
}

function deal(seed: number, hand: number): number[][] {
  const rng = mulberry32(seed * 7919 + hand * 104729 + 17);
  const deck = Array.from({ length: 52 }, (_, i) => i);
  for (let i = 51; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return [0, 1, 2, 3].map((k) => deck.slice(k * 13, k * 13 + 13).sort((a, b) => a - b));
}

function holderOf(hands: number[][], card: number): number {
  return hands.findIndex((h) => h.includes(card));
}

function startHand(prev: HeartsState | null, options: HeartsOptions, seed: number, hand: number, scores: number[], ply: number): HeartsState {
  const hands = deal(seed, hand);
  const pass = options.passing && passDir(hand) !== 3;
  return {
    options,
    seed,
    hand,
    hands,
    phase: pass ? "pass" : "play",
    passing: [null, null, null, null],
    received: [[], [], [], []],
    trick: [],
    tricks: [],
    toMove: pass ? 0 : holderOf(hands, TWO_CLUBS),
    heartsBroken: false,
    taken: [[], [], [], []],
    scores,
    ply,
    lastHand: prev?.lastHand ?? null,
  };
}

export function initialState(options: HeartsOptions, seed = 1): HeartsState {
  return startHand(null, options, seed, 0, [0, 0, 0, 0], 0);
}

export const firstTrick = (s: HeartsState) => s.tricks.length === 0;

export function legalCards(s: HeartsState): number[] {
  const hand = s.hands[s.toMove];
  if (s.trick.length === 0) {
    if (firstTrick(s)) return [TWO_CLUBS];
    if (!s.heartsBroken) {
      const nonHearts = hand.filter((c) => suitOf(c) !== 3);
      if (nonHearts.length) return nonHearts;
    }
    return hand.slice();
  }
  const led = suitOf(s.trick[0].card);
  const follow = hand.filter((c) => suitOf(c) === led);
  if (follow.length) return follow;
  if (firstTrick(s)) {
    const clean = hand.filter((c) => !isPenalty(c));
    if (clean.length) return clean;
  }
  return hand.slice();
}

export function legalMoves(s: HeartsState): HeartsMove[] {
  if (gameResult(s)) return [];
  if (s.phase === "pass") return []; // passes are chosen by the bot from the hand (too many to list)
  return legalCards(s).map((card) => ({ kind: "play" as const, card }));
}

export function trickWinner(trick: Array<{ seat: number; card: number }>): number {
  const led = suitOf(trick[0].card);
  let best = trick[0];
  for (const t of trick) if (suitOf(t.card) === led && t.card > best.card) best = t;
  return best.seat;
}

/** Points each seat would score for the cards taken (moon applied). */
export function handPoints(taken: number[][], o: HeartsOptions): { points: number[]; moon: number } {
  const raw = taken.map((cs) => cs.reduce((a, c) => a + cardPoints(c), 0));
  const moon = o.moon ? raw.findIndex((p) => p === 26) : -1;
  const points = moon >= 0 ? raw.map((_, i) => (i === moon ? 0 : 26)) : raw;
  if (o.jackDiamonds) taken.forEach((cs, i) => cs.includes(JD) && (points[i] -= 10));
  return { points, moon };
}

export function applyMove(s: HeartsState, mv: HeartsMove): HeartsState {
  if (mv.kind === "pass") {
    const passing = s.passing.slice();
    passing[s.toMove] = mv.cards.slice().sort((a, b) => a - b);
    if (s.toMove < 3) return { ...s, passing, toMove: s.toMove + 1, ply: s.ply + 1 };
    const hands = s.hands.map((h, i) => h.filter((c) => !passing[i]!.includes(c)));
    const received: number[][] = [[], [], [], []];
    for (let i = 0; i < 4; i++) {
      const to = passTarget(i, s.hand);
      received[to] = passing[i]!;
      hands[to] = [...hands[to], ...passing[i]!];
    }
    for (const h of hands) h.sort((a, b) => a - b);
    return { ...s, hands, passing, received, phase: "play", toMove: holderOf(hands, TWO_CLUBS), ply: s.ply + 1 };
  }
  const seat = s.toMove;
  const hands = s.hands.map((h, i) => (i === seat ? h.filter((c) => c !== mv.card) : h));
  const trick = [...s.trick, { seat, card: mv.card }];
  const heartsBroken = s.heartsBroken || suitOf(mv.card) === 3;
  if (trick.length < 4) return { ...s, hands, trick, toMove: (seat + 1) % 4, heartsBroken, ply: s.ply + 1 };
  const winner = trickWinner(trick);
  const taken = s.taken.map((t, i) => (i === winner ? [...t, ...trick.map((x) => x.card).filter((c) => isPenalty(c) || c === JD)] : t));
  const tricks = [...s.tricks, { cards: trick, winner }];
  if (hands[0].length > 0) return { ...s, hands, trick: [], tricks, taken, toMove: winner, heartsBroken, ply: s.ply + 1 };
  const hp = handPoints(taken, s.options);
  const scores = s.scores.map((x, i) => x + hp.points[i]);
  const done = scores.some((x) => x >= s.options.target) || s.hand + 1 >= MAX_HANDS;
  if (done) return { ...s, hands, trick: [], tricks, taken, scores, heartsBroken, ply: s.ply + 1, lastHand: hp, phase: "play", toMove: -1 };
  const next = startHand(s, s.options, s.seed, s.hand + 1, scores, s.ply + 1);
  return { ...next, lastHand: hp };
}

export function gameResult(s: HeartsState): GameResult | null {
  if (s.toMove !== -1) return null;
  const low = Math.min(...s.scores);
  const leaders = s.scores.map((x, i) => [x, i]).filter(([x]) => x === low).map(([, i]) => i);
  const hit = s.scores.some((x) => x >= s.options.target);
  const why = hit ? `a score reached ${s.options.target}` : "the match hit the length limit";
  if (leaders.length > 1) return { winner: null, ruleId: "end", reason: `${why} and ${leaders.map((i) => PLAYER_NAMES[i]).join(" and ")} share the lowest score, ${low}` };
  return { winner: leaders[0], ruleId: "end", reason: `${why}: ${PLAYER_NAMES[leaders[0]]} has the lowest score, ${low}` };
}

export function moveNotation(s: HeartsState, mv: HeartsMove): string {
  if (mv.kind === "pass") return `pass ${mv.cards.map(cardName).join(" ")}`;
  return cardName(mv.card);
}

export function moveRuleIds(s: HeartsState, mv: HeartsMove): string[] {
  if (mv.kind === "pass") return ["pass"];
  const ids: string[] = [];
  if (s.ply === 0 || (s.tricks.length === 0 && s.trick.length === 0)) ids.push("deal");
  if (s.trick.length === 0) ids.push(s.tricks.length === 0 ? "first" : "lead");
  else ids.push(suitOf(mv.card) === suitOf(s.trick[0].card) ? "follow" : "discard");
  if (s.tricks.length === 0 && s.trick.length > 0) ids.push("first");
  if (s.trick.length === 0 && !s.heartsBroken && suitOf(mv.card) === 3) ids.push("hearts");
  if (s.trick.length === 0 && s.heartsBroken === false && s.tricks.length > 0) ids.push("hearts");
  if (s.trick.length === 3) {
    ids.push("trick");
    if (s.hands[s.toMove].length === 1) ids.push("score");
  }
  return [...new Set(ids)];
}

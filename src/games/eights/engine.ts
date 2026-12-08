import type { GameResult } from "../../core/game";
import { mulberry32 } from "../../core/rng";
import type { EightsOptions } from "./options";

/**
 * Crazy Eights for two players. Cards are 0..51: suit * 13 + rank, rank 0 = 2
 * up to 12 = ace. Suits: 0 clubs, 1 diamonds, 2 spades, 3 hearts. Seat 0
 * South, seat 1 North.
 */
export interface EightsState {
  options: EightsOptions;
  seed: number;
  hand: number;
  hands: number[][];
  stock: number[];
  /** Discard pile, top card last. */
  pile: number[];
  /** The suit to follow (named by an eight, or the top card's suit). */
  suit: number;
  toMove: 0 | 1;
  /** Cards drawn this turn (draw-one rule: one draw, then play or pass). */
  drewThisTurn: number;
  /** The card drawn most recently this turn, or null. */
  drawn: number | null;
  /** Passes in a row with an empty stock (two ends the hand). */
  passes: number;
  scores: number[];
  ply: number;
  lastHand: { hand: number; winner: 0 | 1 | null; points: number; blocked: boolean; values: number[] } | null;
}

export type EightsMove = { kind: "play"; card: number; suit: number } | { kind: "draw" } | { kind: "pass" };

export const PLAYER_NAMES = ["South", "North"] as const;
export const SUITS = ["♣", "♦", "♠", "♥"] as const;
export const SUIT_NAMES = ["clubs", "diamonds", "spades", "hearts"] as const;
const RANKS = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"];
export const EIGHT = 6;
export const MAX_HANDS = 30;

export const suitOf = (c: number) => Math.floor(c / 13);
export const rankOf = (c: number) => c % 13;
export const isEight = (c: number) => rankOf(c) === EIGHT;
export const cardName = (c: number) => RANKS[rankOf(c)] + SUITS[suitOf(c)];
/** Penalty value of a card left in hand: eights 50, court cards 10, aces 1, others their number. */
export function cardValue(c: number): number {
  const r = rankOf(c);
  if (r === EIGHT) return 50;
  if (r >= 9 && r <= 11) return 10;
  if (r === 12) return 1;
  return r + 2;
}
export const handValue = (h: number[]) => h.reduce((a, c) => a + cardValue(c), 0);
export const target = (o: EightsOptions) => (o.short ? 50 : 100);

function deal(seed: number, hand: number): number[] {
  const rng = mulberry32(seed * 7919 + hand * 104729 + 53);
  const deck = Array.from({ length: 52 }, (_, i) => i);
  for (let i = 51; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function startHand(options: EightsOptions, seed: number, hand: number, scores: number[], ply: number, lastHand: EightsState["lastHand"]): EightsState {
  const deck = deal(seed, hand);
  const hands = [deck.slice(0, 7).sort((a, b) => a - b), deck.slice(7, 14).sort((a, b) => a - b)];
  let stock = deck.slice(14);
  // The starter may not be an eight: such a card goes to the bottom of the stock.
  while (isEight(stock[0])) stock = [...stock.slice(1), stock[0]];
  const starter = stock[0];
  stock = stock.slice(1);
  // The dealer alternates; the non-dealer plays first.
  const first = (hand % 2) as 0 | 1;
  return { options, seed, hand, hands, stock, pile: [starter], suit: suitOf(starter), toMove: first, drewThisTurn: 0, drawn: null, passes: 0, scores, ply, lastHand };
}

export function initialState(options: EightsOptions, seed = 1): EightsState {
  return startHand(options, seed, 0, [0, 0], 0, null);
}

export const top = (s: EightsState) => s.pile[s.pile.length - 1];

export function fits(s: EightsState, c: number): boolean {
  return isEight(c) || suitOf(c) === s.suit || rankOf(c) === rankOf(top(s));
}

export function legalMoves(s: EightsState): EightsMove[] {
  if (gameResult(s)) return [];
  const hand = s.hands[s.toMove];
  const out: EightsMove[] = [];
  // Under the draw-one rule, after drawing only the drawn card may be played.
  const pool = s.options.drawOne && s.drewThisTurn > 0 && s.drawn !== null ? [s.drawn] : hand;
  for (const c of pool) {
    if (!fits(s, c)) continue;
    if (isEight(c)) for (let suit = 0; suit < 4; suit++) out.push({ kind: "play", card: c, suit });
    else out.push({ kind: "play", card: c, suit: suitOf(c) });
  }
  if (out.length) return out;
  if (s.stock.length && !(s.options.drawOne && s.drewThisTurn > 0)) return [{ kind: "draw" }];
  return [{ kind: "pass" }];
}

function endHand(s: EightsState, winner: 0 | 1 | null, blocked: boolean): EightsState {
  const values = s.hands.map(handValue);
  let points = 0;
  if (winner !== null) points = blocked ? values[1 - winner] - values[winner] : values[1 - winner];
  const scores = s.scores.slice();
  if (winner !== null) scores[winner] += points;
  const lastHand = { hand: s.hand, winner, points, blocked, values };
  const done = scores.some((x) => x >= target(s.options)) || s.hand + 1 >= MAX_HANDS;
  if (done) return { ...s, scores, lastHand, ply: s.ply + 1 };
  return startHand(s.options, s.seed, s.hand + 1, scores, s.ply + 1, lastHand);
}

export function applyMove(s: EightsState, mv: EightsMove): EightsState {
  const p = s.toMove;
  const foe = (1 - p) as 0 | 1;
  if (mv.kind === "draw") {
    const hands = s.hands.map((h) => h.slice());
    const card = s.stock[0];
    hands[p].push(card);
    hands[p].sort((a, b) => a - b);
    return { ...s, hands, stock: s.stock.slice(1), drewThisTurn: s.drewThisTurn + 1, ply: s.ply + 1, drawn: card };
  }
  if (mv.kind === "pass") {
    const passes = s.stock.length === 0 ? s.passes + 1 : 0;
    const t = { ...s, toMove: foe, drewThisTurn: 0, passes, drawn: null };
    if (passes >= 2) {
      const v = s.hands.map(handValue);
      return endHand(t, v[0] < v[1] ? 0 : v[1] < v[0] ? 1 : null, true);
    }
    return { ...t, ply: s.ply + 1 };
  }
  const hands = s.hands.map((h) => h.slice());
  hands[p] = hands[p].filter((c) => c !== mv.card);
  const t = { ...s, hands, pile: [...s.pile, mv.card], suit: mv.suit, toMove: foe, drewThisTurn: 0, passes: 0, drawn: null };
  if (hands[p].length === 0) return endHand(t, p, false);
  return { ...t, ply: s.ply + 1 };
}

export function gameResult(s: EightsState): GameResult | null {
  const goal = target(s.options);
  const [a, b] = s.scores;
  if (a >= goal || b >= goal) {
    const w = a > b ? 0 : 1;
    return { winner: w, ruleId: "match", reason: `${PLAYER_NAMES[w]} reached ${goal} points first, ${Math.max(a, b)} to ${Math.min(a, b)}` };
  }
  if (s.lastHand && s.lastHand.hand + 1 >= MAX_HANDS) return { winner: a === b ? null : a > b ? 0 : 1, ruleId: "limit", reason: "the match hit the length limit" };
  return null;
}

export function moveNotation(mv: EightsMove): string {
  if (mv.kind !== "play") return mv.kind;
  return isEight(mv.card) ? `${cardName(mv.card)} (${SUIT_NAMES[mv.suit]})` : cardName(mv.card);
}

export function moveRuleIds(s: EightsState, mv: EightsMove): string[] {
  if (mv.kind === "draw") return ["draw"];
  if (mv.kind === "pass") return s.stock.length ? ["draw"] : ["draw", "blocked"];
  const ids = ["play"];
  if (isEight(mv.card)) ids.push("eights");
  if (s.hands[s.toMove].length === 1) ids.push("out", "scoring");
  return ids;
}

/** Rough chance that `seat` wins the match from the scores alone (a guess). */
export function matchChance(s: EightsState, seat: number): number {
  const r = gameResult(s);
  if (r) return r.winner === seat ? 1 : r.winner === null ? 0.5 : 0;
  const diff = s.scores[seat] - s.scores[1 - seat];
  return 1 / (1 + Math.exp(-diff / (target(s.options) * 0.3 + 5)));
}

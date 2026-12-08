import type { GameResult } from "../../core/game";
import { mulberry32 } from "../../core/rng";
import type { SpadesOptions } from "./options";

/**
 * Partnership Spades. Cards 0..51: suit * 13 + rank, rank 0 = 2 up to 12 = ace.
 * Suits: 0 clubs, 1 diamonds, 2 hearts, 3 spades (trump). Seats clockwise:
 * 0 South, 1 West, 2 North, 3 East. Teams: 0 = North and South, 1 = East and West.
 */
export interface SpadesState {
  options: SpadesOptions;
  seed: number;
  hand: number;
  dealer: number;
  hands: number[][];
  phase: "bid" | "play";
  bids: Array<number | null>;
  trick: Array<{ seat: number; card: number }>;
  tricks: Array<{ cards: Array<{ seat: number; card: number }>; winner: number }>;
  /** Tricks taken this hand per seat. */
  won: number[];
  spadesBroken: boolean;
  /** Match scores and bags per team. */
  scores: number[];
  bags: number[];
  toMove: number;
  ply: number;
  lastHand: HandScore | null;
}

export interface HandScore {
  /** Points per team this hand. */
  points: number[];
  /** Team made its contract (null when the team bid only nils). */
  made: Array<boolean | null>;
  /** Nil results per seat: true made, false failed, null no nil. */
  nils: Array<boolean | null>;
  /** Overtricks per team this hand, and whether a 10-bag penalty hit. */
  overtricks: number[];
  bagPenalty: boolean[];
}

export type SpadesMove = { kind: "bid"; n: number } | { kind: "play"; card: number };

export const PLAYER_NAMES = ["South", "West", "North", "East"] as const;
export const TEAM_NAMES = ["North and South", "East and West"] as const;
export const SUITS = ["♣", "♦", "♥", "♠"] as const;
export const SUIT_NAMES = ["clubs", "diamonds", "hearts", "spades"] as const;
const RANKS = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"];
export const SPADE = 3;
export const MAX_HANDS = 25;

export const suitOf = (c: number) => Math.floor(c / 13);
export const rankOf = (c: number) => c % 13;
export const cardName = (c: number) => RANKS[rankOf(c)] + SUITS[suitOf(c)];
export const teamOf = (seat: number) => seat % 2;
export const partnerOf = (seat: number) => (seat + 2) % 4;
export const target = (o: SpadesOptions) => (o.short ? 250 : 500);

function deal(seed: number, hand: number): number[][] {
  const rng = mulberry32(seed * 7919 + hand * 104729 + 31);
  const deck = Array.from({ length: 52 }, (_, i) => i);
  for (let i = 51; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return [0, 1, 2, 3].map((k) => deck.slice(k * 13, k * 13 + 13).sort((a, b) => a - b));
}

function startHand(options: SpadesOptions, seed: number, hand: number, scores: number[], bags: number[], ply: number, lastHand: HandScore | null): SpadesState {
  const dealer = (hand + 3) % 4; // East deals first, so South bids and leads first.
  return {
    options, seed, hand, dealer,
    hands: deal(seed, hand),
    phase: "bid",
    bids: [null, null, null, null],
    trick: [], tricks: [], won: [0, 0, 0, 0],
    spadesBroken: false,
    scores, bags,
    toMove: (dealer + 1) % 4,
    ply, lastHand,
  };
}

export function initialState(options: SpadesOptions, seed = 1): SpadesState {
  return startHand(options, seed, 0, [0, 0], [0, 0], 0, null);
}

export function legalCards(s: SpadesState): number[] {
  const hand = s.hands[s.toMove];
  if (s.trick.length === 0) {
    if (!s.spadesBroken) {
      const other = hand.filter((c) => suitOf(c) !== SPADE);
      if (other.length) return other;
    }
    return hand.slice();
  }
  const led = suitOf(s.trick[0].card);
  const follow = hand.filter((c) => suitOf(c) === led);
  return follow.length ? follow : hand.slice();
}

export function legalMoves(s: SpadesState): SpadesMove[] {
  if (gameResult(s)) return [];
  if (s.phase === "bid") {
    const out: SpadesMove[] = [];
    for (let n = s.options.nil ? 0 : 1; n <= 13; n++) out.push({ kind: "bid", n });
    return out;
  }
  return legalCards(s).map((card) => ({ kind: "play" as const, card }));
}

export function trickWinner(trick: Array<{ seat: number; card: number }>): number {
  const led = suitOf(trick[0].card);
  let best = trick[0];
  for (const t of trick) {
    const bs = suitOf(best.card);
    const ts = suitOf(t.card);
    if ((ts === bs && t.card > best.card) || (ts === SPADE && bs !== SPADE)) best = t;
  }
  void led;
  return best.seat;
}

/** Score a finished hand from bids and tricks. */
export function scoreHand(o: SpadesOptions, bids: number[], won: number[], bagsBefore: number[]): { score: HandScore; bags: number[] } {
  const points = [0, 0];
  const made: Array<boolean | null> = [null, null];
  const nils: Array<boolean | null> = [null, null, null, null];
  const overtricks = [0, 0];
  const bagPenalty = [false, false];
  const bags = bagsBefore.slice();
  for (const team of [0, 1]) {
    const seats = [team, team + 2];
    let contract = 0;
    let tricks = 0;
    for (const seat of seats) {
      if (bids[seat] === 0) {
        nils[seat] = won[seat] === 0;
        points[team] += won[seat] === 0 ? 100 : -100;
        overtricks[team] += won[seat];
      } else {
        contract += bids[seat];
        tricks += won[seat];
      }
    }
    if (contract > 0) {
      made[team] = tricks >= contract;
      if (made[team]) {
        points[team] += 10 * contract;
        overtricks[team] += tricks - contract;
      } else points[team] -= 10 * contract;
    }
    points[team] += overtricks[team];
    if (o.bags) {
      bags[team] += overtricks[team];
      if (bags[team] >= 10) {
        bags[team] -= 10;
        points[team] -= 100;
        bagPenalty[team] = true;
      }
    }
  }
  return { score: { points, made, nils, overtricks, bagPenalty }, bags };
}

export function applyMove(s: SpadesState, mv: SpadesMove): SpadesState {
  if (mv.kind === "bid") {
    const bids = s.bids.slice();
    bids[s.toMove] = mv.n;
    const done = bids.every((b) => b !== null);
    return { ...s, bids, phase: done ? "play" : "bid", toMove: (s.toMove + 1) % 4, ply: s.ply + 1 };
  }
  const seat = s.toMove;
  const hands = s.hands.map((h, i) => (i === seat ? h.filter((c) => c !== mv.card) : h));
  const trick = [...s.trick, { seat, card: mv.card }];
  const spadesBroken = s.spadesBroken || suitOf(mv.card) === SPADE;
  if (trick.length < 4) return { ...s, hands, trick, toMove: (seat + 1) % 4, spadesBroken, ply: s.ply + 1 };
  const winner = trickWinner(trick);
  const won = s.won.map((w, i) => (i === winner ? w + 1 : w));
  const tricks = [...s.tricks, { cards: trick, winner }];
  if (hands[0].length > 0) return { ...s, hands, trick: [], tricks, won, toMove: winner, spadesBroken, ply: s.ply + 1 };
  const { score, bags } = scoreHand(s.options, s.bids as number[], won, s.bags);
  const scores = s.scores.map((x, i) => x + score.points[i]);
  const end = { ...s, hands, trick: [], tricks, won, spadesBroken, scores, bags, ply: s.ply + 1, lastHand: score };
  const goal = target(s.options);
  const over = (scores.some((x) => x >= goal) && scores[0] !== scores[1]) || s.hand + 1 >= MAX_HANDS;
  if (over) return { ...end, toMove: -1 };
  return startHand(s.options, s.seed, s.hand + 1, scores, bags, s.ply + 1, score);
}

export function gameResult(s: SpadesState): GameResult | null {
  if (s.toMove !== -1) return null;
  const [a, b] = s.scores;
  const goal = target(s.options);
  if (a === b) return { winner: null, ruleId: "limit", reason: `the match hit the length limit with the scores level at ${a}` };
  const w = a > b ? 0 : 1;
  const reached = Math.max(a, b) >= goal;
  return { winner: w, ruleId: reached ? "score" : "limit", reason: `${TEAM_NAMES[w]} ${reached ? `reached ${goal} first` : "lead when the match hit the length limit"}, ${Math.max(a, b)} to ${Math.min(a, b)}` };
}

export function moveNotation(mv: SpadesMove): string {
  if (mv.kind === "bid") return mv.n === 0 ? "bid nil" : `bid ${mv.n}`;
  return cardName(mv.card);
}

export function moveRuleIds(s: SpadesState, mv: SpadesMove): string[] {
  if (mv.kind === "bid") return s.bids.every((b) => b === null) ? ["deal", "bid"] : ["bid"];
  const ids: string[] = [];
  if (s.trick.length === 0) ids.push("lead");
  else ids.push(suitOf(mv.card) === suitOf(s.trick[0].card) ? "follow" : "trump");
  if (s.trick.length === 3) ids.push("trick");
  if (s.trick.length === 3 && s.hands[s.toMove].length === 1) ids.push("score");
  return ids;
}

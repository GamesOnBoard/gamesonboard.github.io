import type { GameResult, PlayerId } from "../../core/game";
import { mulberry32 } from "../../core/rng";
import type { GinOptions } from "./options";

/**
 * Gin Rummy for two. Cards 0..51: suit * 13 + rank, rank 0 = ace (low) up to
 * 12 = king. Suits: 0 clubs, 1 diamonds, 2 hearts, 3 spades.
 * Seats: 0 South, 1 North. Hands are shown face up in the viewer.
 */
export interface GinState {
  options: GinOptions;
  seed: number;
  hand: number;
  hands: number[][];
  stock: number[];
  discard: number[];
  toMove: PlayerId;
  phase: "draw" | "discard";
  /** The card just taken from the discard pile (may not be thrown straight back), or -1. */
  took: number;
  scores: number[];
  ply: number;
  lastHand: HandEnd | null;
}

export interface HandEnd {
  hand: number;
  /** Seat that knocked or went gin, or null when the stock ran out. */
  knocker: PlayerId | null;
  gin: boolean;
  undercut: boolean;
  /** Seat that scored, and how much. */
  winner: PlayerId | null;
  points: number;
  deadwood: number[];
  /** Cards the defender laid off on the knocker's melds. */
  layoffs: number[];
  melds: number[][][];
}

export type GinMove = { kind: "draw"; from: "stock" | "discard" } | { kind: "discard"; card: number; knock: boolean };

export const PLAYER_NAMES = ["South", "North"] as const;
export const SUITS = ["♣", "♦", "♥", "♠"] as const;
const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
export const GIN_BONUS = 25;
export const UNDERCUT_BONUS = 25;
export const KNOCK_LIMIT = 10;
export const MAX_HANDS = 30;

export const suitOf = (c: number) => Math.floor(c / 13);
export const rankOf = (c: number) => c % 13;
export const cardName = (c: number) => RANKS[rankOf(c)] + SUITS[suitOf(c)];
export const cardValue = (c: number) => Math.min(10, rankOf(c) + 1);
export const target = (o: GinOptions) => (o.short ? 50 : 100);

/** Every set (3 or 4 of a rank) and run (3+ in a suit) that can be formed from the cards. */
export function possibleMelds(cards: number[]): number[][] {
  const out: number[][] = [];
  const has = new Set(cards);
  for (let r = 0; r < 13; r++) {
    const same = [0, 1, 2, 3].map((s) => s * 13 + r).filter((c) => has.has(c));
    if (same.length >= 3) {
      if (same.length === 4) {
        out.push(same);
        for (let skip = 0; skip < 4; skip++) out.push(same.filter((_, i) => i !== skip));
      } else out.push(same);
    }
  }
  for (let s = 0; s < 4; s++)
    for (let start = 0; start < 11; start++)
      for (let len = 3; start + len <= 13; len++) {
        const run = Array.from({ length: len }, (_, i) => s * 13 + start + i);
        if (!run.every((c) => has.has(c))) break;
        out.push(run);
      }
  return out;
}

/** The arrangement of melds that leaves the least deadwood. */
export function bestMelds(cards: number[]): { melds: number[][]; deadwood: number; loose: number[] } {
  const melds = possibleMelds(cards);
  let best = { melds: [] as number[][], deadwood: cards.reduce((a, c) => a + cardValue(c), 0) };
  const total = best.deadwood;
  const go = (i: number, used: Set<number>, chosen: number[][], saved: number) => {
    if (total - saved < best.deadwood) best = { melds: chosen.slice(), deadwood: total - saved };
    for (let k = i; k < melds.length; k++) {
      const m = melds[k];
      if (m.some((c) => used.has(c))) continue;
      m.forEach((c) => used.add(c));
      chosen.push(m);
      go(k + 1, used, chosen, saved + m.reduce((a, c) => a + cardValue(c), 0));
      chosen.pop();
      m.forEach((c) => used.delete(c));
    }
  };
  go(0, new Set(), [], 0);
  const inMeld = new Set(best.melds.flat());
  return { ...best, loose: cards.filter((c) => !inMeld.has(c)) };
}

export const deadwoodOf = (cards: number[]) => bestMelds(cards).deadwood;

function shuffled(seed: number, hand: number): number[] {
  const rng = mulberry32(seed * 7919 + hand * 104729 + 53);
  const deck = Array.from({ length: 52 }, (_, i) => i);
  for (let i = 51; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function startHand(options: GinOptions, seed: number, hand: number, scores: number[], ply: number, lastHand: HandEnd | null): GinState {
  const deck = shuffled(seed, hand);
  const hands = [deck.slice(0, 10).sort((a, b) => a - b), deck.slice(10, 20).sort((a, b) => a - b)];
  return { options, seed, hand, hands, stock: deck.slice(21), discard: [deck[20]], toMove: (hand % 2) as PlayerId, phase: "draw", took: -1, scores, ply, lastHand };
}

export function initialState(options: GinOptions, seed = 1): GinState {
  return startHand(options, seed, 0, [0, 0], 0, null);
}

export function canKnock(s: GinState, hand: number[]): boolean {
  const d = deadwoodOf(hand);
  return d === 0 || (!s.options.ginOnly && d <= KNOCK_LIMIT);
}

export function legalMoves(s: GinState): GinMove[] {
  if (gameResult(s)) return [];
  if (s.phase === "draw") {
    const out: GinMove[] = [{ kind: "draw", from: "stock" }];
    if (s.discard.length) out.push({ kind: "draw", from: "discard" });
    return out;
  }
  const hand = s.hands[s.toMove];
  const out: GinMove[] = [];
  for (const card of hand) {
    if (card === s.took) continue;
    out.push({ kind: "discard", card, knock: false });
    if (canKnock(s, hand.filter((c) => c !== card))) out.push({ kind: "discard", card, knock: true });
  }
  return out;
}

/** Lay off the defender's loose cards on the knocker's melds, as many as fit. */
function layOff(melds: number[][], loose: number[]): { melds: number[][]; laid: number[] } {
  const ms = melds.map((m) => m.slice().sort((a, b) => a - b));
  const laid: number[] = [];
  let changed = true;
  while (changed) {
    changed = false;
    for (const c of loose) {
      if (laid.includes(c)) continue;
      for (const m of ms) {
        const isSet = m.every((x) => rankOf(x) === rankOf(m[0]));
        const fits = isSet
          ? rankOf(c) === rankOf(m[0]) && m.length < 4
          : suitOf(c) === suitOf(m[0]) && (c === m[0] - 1 && rankOf(m[0]) > 0 ? true : c === m[m.length - 1] + 1 && rankOf(m[m.length - 1]) < 12);
        if (fits) {
          m.push(c);
          m.sort((a, b) => a - b);
          laid.push(c);
          changed = true;
          break;
        }
      }
    }
  }
  return { melds: ms, laid };
}

export function scoreKnock(o: GinOptions, knocker: PlayerId, hands: number[][], hand: number): HandEnd {
  const def = (1 - knocker) as PlayerId;
  const k = bestMelds(hands[knocker]);
  const d = bestMelds(hands[def]);
  const gin = k.deadwood === 0;
  let laid: number[] = [];
  let kMelds = k.melds;
  if (!gin) ({ melds: kMelds, laid } = layOff(k.melds, d.loose));
  const defDead = d.loose.filter((c) => !laid.includes(c)).reduce((a, c) => a + cardValue(c), 0);
  const deadwood = knocker === 0 ? [k.deadwood, defDead] : [defDead, k.deadwood];
  if (gin) return { hand, knocker, gin, undercut: false, winner: knocker, points: defDead + GIN_BONUS, deadwood, layoffs: [], melds: knocker === 0 ? [kMelds, d.melds] : [d.melds, kMelds] };
  const undercut = defDead <= k.deadwood;
  const points = undercut ? k.deadwood - defDead + (o.noUndercutBonus ? 0 : UNDERCUT_BONUS) : defDead - k.deadwood;
  return { hand, knocker, gin, undercut, winner: undercut ? def : knocker, points, deadwood, layoffs: laid, melds: knocker === 0 ? [kMelds, d.melds] : [d.melds, kMelds] };
}

function endHand(s: GinState, end: HandEnd, hands: number[][], discard: number[]): GinState {
  const scores = s.scores.slice();
  if (end.winner !== null) scores[end.winner] += end.points;
  const over = scores.some((x) => x >= target(s.options)) || s.hand + 1 >= MAX_HANDS;
  if (over) return { ...s, hands, discard, scores, ply: s.ply + 1, lastHand: end, phase: "draw", toMove: -1 as unknown as PlayerId };
  return startHand(s.options, s.seed, s.hand + 1, scores, s.ply + 1, end);
}

export function applyMove(s: GinState, mv: GinMove): GinState {
  const p = s.toMove;
  if (mv.kind === "draw") {
    const hands = s.hands.map((h) => h.slice());
    if (mv.from === "stock") {
      hands[p].push(s.stock[0]);
      hands[p].sort((a, b) => a - b);
      return { ...s, hands, stock: s.stock.slice(1), phase: "discard", took: -1, ply: s.ply + 1 };
    }
    const card = s.discard[s.discard.length - 1];
    hands[p].push(card);
    hands[p].sort((a, b) => a - b);
    return { ...s, hands, discard: s.discard.slice(0, -1), phase: "discard", took: card, ply: s.ply + 1 };
  }
  const hands = s.hands.map((h, i) => (i === p ? h.filter((c) => c !== mv.card) : h.slice()));
  const discard = [...s.discard, mv.card];
  if (mv.knock) return endHand(s, scoreKnock(s.options, p, hands, s.hand), hands, discard);
  // With only two cards left in the stock, the hand is dead and nobody scores.
  if (s.stock.length <= 2) {
    const dead: HandEnd = { hand: s.hand, knocker: null, gin: false, undercut: false, winner: null, points: 0, deadwood: hands.map(deadwoodOf), layoffs: [], melds: hands.map((h) => bestMelds(h).melds) };
    return endHand(s, dead, hands, discard);
  }
  return { ...s, hands, discard, toMove: (1 - p) as PlayerId, phase: "draw", took: -1, ply: s.ply + 1 };
}

export function gameResult(s: GinState): GameResult | null {
  if ((s.toMove as number) !== -1) return null;
  const [a, b] = s.scores;
  if (a === b) return { winner: null, ruleId: "limit", reason: `the match hit the length limit level at ${a}` };
  const w = a > b ? 0 : 1;
  const reached = Math.max(a, b) >= target(s.options);
  return { winner: w, ruleId: reached ? "score" : "limit", reason: `${PLAYER_NAMES[w]} ${reached ? `reached ${target(s.options)} first` : "led when the match hit the length limit"}, ${Math.max(a, b)} to ${Math.min(a, b)}` };
}

export function moveNotation(s: GinState, mv: GinMove): string {
  if (mv.kind === "draw") return mv.from === "stock" ? "draw stock" : `take ${cardName(s.discard[s.discard.length - 1])}`;
  return `${mv.knock ? (deadwoodOf(s.hands[s.toMove].filter((c) => c !== mv.card)) === 0 ? "gin, " : "knock, ") : ""}discard ${cardName(mv.card)}`;
}

export function moveRuleIds(s: GinState, mv: GinMove): string[] {
  if (mv.kind === "draw") return s.ply === 0 || (s.discard.length === 1 && s.stock.length === 31) ? ["deal", "draw"] : ["draw"];
  const ids = ["discard"];
  if (mv.knock) ids.push("knock", "score");
  else if (s.stock.length <= 2) ids.push("dead");
  return ids;
}

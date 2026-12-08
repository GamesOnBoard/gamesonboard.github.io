import type { GameResult } from "../../core/game";
import type { Rng } from "../../core/rng";
import type { LiarsOptions } from "./options";

/**
 * Liar's Dice for two players. Each holds dice hidden under a cup. A bid
 * claims "at least q dice show face f" across both cups. Each bid must be
 * higher: more dice, or the same number of a higher face. Instead of bidding,
 * a player may call the last bid a lie (or, with spot-on, exactly right).
 */
export interface Bid {
  q: number;
  f: number;
}

export interface LiarsState {
  options: LiarsOptions;
  /** dice[seat], sorted. */
  dice: number[][];
  bid: (Bid & { by: 0 | 1 }) | null;
  /** Bids made this round, in order. */
  bids: Array<Bid & { by: 0 | 1 }>;
  toMove: 0 | 1;
  round: number;
  ply: number;
}

/**
 * A bid, a challenge, or a spot-on call. Challenges carry the dice rolled for
 * the next round (`next`) so replays are exact.
 */
export type LiarsMove = { kind: "bid"; q: number; f: number } | { kind: "liar"; next: number[][] } | { kind: "spot"; next: number[][] };

export const PLAYER_NAMES = ["Dark", "Light"] as const;
export const startDice = (o: LiarsOptions) => (o.threeDice ? 3 : 5);
const FACE_WORDS = ["", "ones", "twos", "threes", "fours", "fives", "sixes"];
const NUM_WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
export const faceWord = (f: number, q = 2) => (q === 1 ? FACE_WORDS[f].replace(/e?s$/, "").replace("sixe", "six") : FACE_WORDS[f]);
export const numWord = (n: number) => NUM_WORDS[n] ?? String(n);
/** "three 5s", "one 6". */
export const bidText = (b: Bid) => `${numWord(b.q)} ${b.f}${b.q === 1 ? "" : "s"}`;

export function rollDice(rng: Rng, n: number): number[] {
  return Array.from({ length: n }, () => 1 + Math.floor(rng() * 6)).sort((a, b) => a - b);
}

export function initialState(options: LiarsOptions, dice: number[][]): LiarsState {
  return { options, dice: dice.map((d) => d.slice().sort((a, b) => a - b)), bid: null, bids: [], toMove: 0, round: 0, ply: 0 };
}

/** Dice across both cups that count for face f. */
export function countFor(s: Pick<LiarsState, "dice" | "options">, f: number): number {
  let n = 0;
  for (const d of s.dice) for (const x of d) if (x === f || (s.options.wildOnes && x === 1 && f !== 1)) n++;
  return n;
}

export const totalDice = (s: LiarsState) => s.dice[0].length + s.dice[1].length;
const minFace = (o: LiarsOptions) => (o.wildOnes ? 2 : 1);

export function isHigher(a: Bid, b: Bid | null): boolean {
  if (!b) return true;
  return a.q > b.q || (a.q === b.q && a.f > b.f);
}

export function legalMoves(s: LiarsState): LiarsMove[] {
  if (gameResult(s)) return [];
  const out: LiarsMove[] = [];
  const n = totalDice(s);
  for (let q = 1; q <= n; q++) for (let f = minFace(s.options); f <= 6; f++) if (isHigher({ q, f }, s.bid)) out.push({ kind: "bid", q, f });
  if (s.bid) {
    out.push({ kind: "liar", next: [] });
    if (s.options.spotOn) out.push({ kind: "spot", next: [] });
  }
  return out;
}

/** Who loses a die when this challenge is resolved. */
export function challengeLoser(s: LiarsState, kind: "liar" | "spot"): 0 | 1 {
  const b = s.bid!;
  const c = countFor(s, b.f);
  const caller = s.toMove;
  if (kind === "liar") return c >= b.q ? caller : b.by;
  return c === b.q ? b.by : caller;
}

export function applyMove(s: LiarsState, mv: LiarsMove): LiarsState {
  if (mv.kind === "bid") {
    const bid = { q: mv.q, f: mv.f, by: s.toMove };
    return { ...s, bid, bids: [...s.bids, bid], toMove: (1 - s.toMove) as 0 | 1, ply: s.ply + 1 };
  }
  const loser = challengeLoser(s, mv.kind);
  const counts = [s.dice[0].length, s.dice[1].length];
  counts[loser]--;
  const dice = mv.next.length ? mv.next.map((d) => d.slice().sort((a, b) => a - b)) : counts.map((k, i) => s.dice[i].slice(0, k));
  if (dice[0].length !== counts[0] || dice[1].length !== counts[1]) throw new Error("Next round's dice do not match the dice counts");
  // The loser of a challenge starts the next round.
  return { ...s, dice, bid: null, bids: [], toMove: loser, round: s.round + 1, ply: s.ply + 1 };
}

export function gameResult(s: LiarsState): GameResult | null {
  for (const seat of [0, 1] as const)
    if (s.dice[seat].length === 0) {
      const w = (1 - seat) as 0 | 1;
      return { winner: w, ruleId: "win", reason: `${PLAYER_NAMES[seat]} lost their last die` };
    }
  return null;
}

export function moveNotation(mv: LiarsMove): string {
  if (mv.kind === "bid") return bidText(mv);
  return mv.kind === "liar" ? "call liar" : "call spot on";
}

export function moveRuleIds(s: LiarsState, mv: LiarsMove): string[] {
  if (mv.kind === "bid") return s.bid ? ["raise"] : ["open"];
  return mv.kind === "liar" ? ["challenge", "count"] : ["spot", "count"];
}

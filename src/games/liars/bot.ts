import type { BotLevel, SearchResult } from "../../bots/mcts";
import type { Rng } from "../../core/rng";
import { legalMoves, totalDice, type Bid, type LiarsMove, type LiarsState } from "./engine";

/**
 * Liar's Dice bots. A bot sees only its own dice. For any bid it works out
 * the chance the bid is true from its own dice plus the binomial odds for the
 * opponent's hidden dice. Club and Expert also read the opponent's bids: a
 * player who bids a number probably holds some of it. Expert sometimes bluffs.
 */
export interface LiarsLevel extends BotLevel {
  /** How much weight the bot gives the opponent's bids as evidence (0 = none). */
  reads: number;
  /** Chance of making a bluff bid on a number it does not hold. */
  bluff: number;
  noise: number;
}

export const LIARS_LEVELS: Record<string, LiarsLevel> = {
  beginner: { id: "beginner", name: "Beginner bot", iterations: 0, playoutDepth: 0, reads: 0, bluff: 0, noise: 0.15 },
  club: { id: "club", name: "Club bot", iterations: 0, playoutDepth: 0, reads: 0.6, bluff: 0, noise: 0.03 },
  expert: { id: "expert", name: "Expert bot", iterations: 0, playoutDepth: 0, reads: 1, bluff: 0.15, noise: 0 },
};

function binomTail(n: number, k: number, p: number): number {
  if (k <= 0) return 1;
  if (k > n) return 0;
  let total = 0;
  let c = 1;
  for (let i = 0; i <= n; i++) {
    if (i > 0) c = (c * (n - i + 1)) / i;
    if (i >= k) total += c * p ** i * (1 - p) ** (n - i);
  }
  return total;
}

function binomExact(n: number, k: number, p: number): number {
  if (k < 0 || k > n) return 0;
  let c = 1;
  for (let i = 1; i <= k; i++) c = (c * (n - i + 1)) / i;
  return c * p ** k * (1 - p) ** (n - k);
}

/** Matching dice in `seat`'s own cup for face f. */
export function ownCount(s: LiarsState, seat: number, f: number): number {
  return s.dice[seat].filter((x) => x === f || (s.options.wildOnes && x === 1 && f !== 1)).length;
}

/** Hidden dice the opponent is assumed to hold of face f, from their bids. */
function evidence(s: LiarsState, seat: number, f: number, reads: number): number {
  const theirs = s.bids.filter((b) => b.by !== seat && b.f === f);
  return Math.min(s.dice[1 - seat].length, theirs.length ? reads * 1 : 0);
}

/** Chance, from `seat`'s view, that at least q dice show f (and exactly q, for spot-on). */
export function bidOdds(s: LiarsState, seat: number, b: Bid, reads: number): { atLeast: number; exactly: number } {
  const p = s.options.wildOnes && b.f !== 1 ? 1 / 3 : 1 / 6;
  const mine = ownCount(s, seat, b.f);
  const hidden = s.dice[1 - seat].length;
  const known = Math.floor(evidence(s, seat, b.f, reads));
  const need = b.q - mine - known;
  return { atLeast: binomTail(hidden - known, need, p), exactly: binomExact(hidden - known, need, p) };
}

/** Chance to win the game holding m dice against o, if each round were a coin toss tilted to the bigger cup. */
const memo = new Map<string, number>();
export function gameChance(m: number, o: number): number {
  if (o <= 0) return 1;
  if (m <= 0) return 0;
  const key = `${m},${o}`;
  if (memo.has(key)) return memo.get(key)!;
  const r = 0.5 + 0.12 * ((m - o) / (m + o));
  const v = r * gameChance(m, o - 1) + (1 - r) * gameChance(m - 1, o);
  memo.set(key, v);
  return v;
}

export interface LiarsSearch extends SearchResult<LiarsMove> {
  /** The mover's chance that the standing bid is true, 0..1 (null with no bid). */
  standingTrue: number | null;
}

export function liarsSearch(s: LiarsState, level: LiarsLevel, rng: Rng): LiarsSearch {
  const me = s.toMove;
  const m = s.dice[me].length;
  const o = s.dice[1 - me].length;
  const win = (pRound: number) => pRound * gameChance(m, o - 1) + (1 - pRound) * gameChance(m - 1, o);
  const moves = legalMoves(s);
  const standing = s.bid ? bidOdds(s, me, s.bid, level.reads) : null;
  const n = totalDice(s);
  const scored = moves.map((mv) => {
    let pRound: number;
    if (mv.kind === "liar") pRound = 1 - standing!.atLeast;
    else if (mv.kind === "spot") pRound = standing!.exactly;
    else {
      const t = bidOdds(s, me, mv, level.reads).atLeast;
      // A bid wins the round if it stands when called; the opponent may also raise,
      // which tends to be good for us when our bid was safe. Rough blend (a guess).
      // Bids near the expected count leave the opponent little safe room (a guess at the weight).
      const expected = n * (s.options.wildOnes && mv.f !== 1 ? 1 / 3 : 1 / 6);
      pRound = 0.15 + 0.7 * t + 0.1 * Math.min(1, mv.q / Math.max(1, expected));
      // Prefer modest raises: jumping far ahead only adds risk.
      pRound -= 0.01 * Math.max(0, mv.q - (s.bid?.q ?? Math.ceil(n / 4)) - 1);
      if (level.bluff > 0 && ownCount(s, me, mv.f) === 0 && rng() < level.bluff) pRound += 0.08;
    }
    const value = win(Math.max(0, Math.min(1, pRound)));
    return { move: mv, winRate: value, visits: 1, key: value + (rng() - 0.5) * 2 * level.noise };
  });
  scored.sort((a, b) => b.key - a.key);
  const [chosen, ...rest] = scored;
  rest.sort((a, b) => b.winRate - a.winRate);
  const candidates = [chosen, ...rest].map(({ move, visits, winRate }) => ({ move, visits, winRate }));
  return { move: chosen.move, candidates, iterations: moves.length, standingTrue: standing ? standing.atLeast : null };
}

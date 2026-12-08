import type { BotLevel, SearchResult } from "../../bots/mcts";
import type { Rng } from "../../core/rng";
import { BONUS_AT, boxesOf, boxScore, openBoxes, total, UPPER, upperTotal, type Box, type YachtState } from "./engine";

/**
 * Yacht bots. Scoring a box is judged by its points against what that box
 * usually earns (so a weak roll is not wasted on a valuable box). Re-rolls
 * are judged by the exact odds: for every choice of dice to keep, the bot
 * averages over every way the other dice can land, looking ahead through the
 * rolls left. Beginner skips the odds and keeps its most common number.
 */
export interface YachtLevel extends BotLevel {
  /** How many re-rolls ahead the odds are worked out (0 = rule of thumb only). */
  lookahead: number;
  noise: number;
}

export const YACHT_LEVELS: Record<string, YachtLevel> = {
  beginner: { id: "beginner", name: "Beginner bot", iterations: 0, playoutDepth: 0, lookahead: 0, noise: 3 },
  club: { id: "club", name: "Club bot", iterations: 0, playoutDepth: 0, lookahead: 1, noise: 0.5 },
  expert: { id: "expert", name: "Expert bot", iterations: 0, playoutDepth: 0, lookahead: 2, noise: 0 },
};

/** Rough average a box earns over a game of good play (first guesses). */
export const BOX_AVG: Record<Box, number> = {
  ones: 2, twos: 5, threes: 8, fours: 11.5, fives: 15, sixes: 18,
  three: 20, four: 12, full: 16, smallStraight: 10, littleStraight: 9, bigStraight: 9, choice: 22, yacht: 13,
};

/** How good it is to put these dice in this box now, in points. */
export function boxValue(s: YachtState, seat: number, box: Box, dice: number[]): number {
  const pts = boxScore(box, dice);
  let v = pts - BOX_AVG[box];
  if (s.options.upperBonus && UPPER.includes(box)) {
    const face = UPPER.indexOf(box) + 1;
    const sheet = s.sheets[seat];
    const need = BONUS_AT - upperTotal(sheet);
    if (need > 0) v += (pts - 3 * face) * 0.9; // par for the bonus is three of each number
  }
  return v;
}

/** Every multiset of k dice with its probability. */
const OUTCOMES: Array<Array<{ d: number[]; p: number }>> = [];
for (let k = 0; k <= 5; k++) {
  const m = new Map<string, { d: number[]; p: number }>();
  const total6 = 6 ** k;
  for (let i = 0; i < total6; i++) {
    const d: number[] = [];
    let x = i;
    for (let j = 0; j < k; j++) {
      d.push(1 + (x % 6));
      x = Math.floor(x / 6);
    }
    d.sort((a, b) => a - b);
    const key = d.join("");
    const e = m.get(key) ?? { d, p: 0 };
    e.p += 1 / total6;
    m.set(key, e);
  }
  OUTCOMES.push([...m.values()]);
}

function keeps(d: number[]): number[][] {
  const seen = new Set<string>();
  const out: number[][] = [];
  for (let m = 0; m < 32; m++) {
    const keep = d.filter((_, i) => m & (1 << i));
    const k = keep.join("");
    if (!seen.has(k)) {
      seen.add(k);
      out.push(keep);
    }
  }
  return out;
}

/** Best box value for these dice. */
function bestBox(s: YachtState, seat: number, dice: number[]): number {
  let best = -Infinity;
  for (const b of openBoxes(s, seat)) best = Math.max(best, boxValue(s, seat, b, dice));
  return best;
}

/** Expected value of holding `dice` with `rerolls` re-rolls left, playing on optimally. */
function makeValue(s: YachtState, seat: number) {
  const memo = new Map<string, number>();
  const value = (dice: number[], rerolls: number): number => {
    const key = dice.join("") + "|" + rerolls;
    const hit = memo.get(key);
    if (hit !== undefined) return hit;
    let best = bestBox(s, seat, dice);
    if (rerolls > 0) for (const keep of keeps(dice)) if (keep.length < 5) best = Math.max(best, keepValue(keep, rerolls));
    memo.set(key, best);
    return best;
  };
  const keepValue = (keep: number[], rerolls: number): number => {
    let e = 0;
    for (const o of OUTCOMES[5 - keep.length]) e += o.p * value([...keep, ...o.d].sort((a, b) => a - b), rerolls - 1);
    return e;
  };
  return { value, keepValue };
}

/** Rough chance that `seat` wins from the sheets: current totals plus par for the open boxes. */
export function winChance(s: YachtState, seat: number): number {
  const proj = (q: number) => total(s, q) + openBoxes(s, q).reduce((a, b) => a + BOX_AVG[b], 0);
  const open = openBoxes(s, 0).length + openBoxes(s, 1).length;
  const sd = 6 + 4.5 * Math.sqrt(open);
  return 1 / (1 + Math.exp(-(proj(seat) - proj(1 - seat)) / sd));
}

type Choice = { kind: "roll"; keep: number[] } | { kind: "score"; box: Box };

export interface YachtSearch extends SearchResult<Choice> {
  /** Expected points (against par) of each candidate, for the explanation. */
  values: number[];
}

export function yachtSearch(s: YachtState, level: YachtLevel, rng: Rng): YachtSearch {
  const seat = s.toMove;
  if (s.dice === null) {
    const move: Choice = { kind: "roll", keep: [] };
    return { move, candidates: [{ move, visits: 1, winRate: winChance(s, seat) }], iterations: 1, values: [0] };
  }
  const dice = s.dice;
  const rerolls = 3 - s.rolls;
  const scored: Array<{ move: Choice; v: number }> = openBoxes(s, seat).map((box) => ({ move: { kind: "score", box }, v: boxValue(s, seat, box, dice) }));
  if (rerolls > 0) {
    if (level.lookahead > 0) {
      const { keepValue } = makeValue(s, seat);
      const depth = Math.min(rerolls, level.lookahead);
      for (const keep of keeps(dice)) if (keep.length < 5) scored.push({ move: { kind: "roll", keep }, v: keepValue(keep, depth) });
    } else {
      // Rule of thumb: keep the most common number (highest on ties).
      const c = [0, 0, 0, 0, 0, 0, 0];
      for (const x of dice) c[x]++;
      let face = 6;
      for (let f = 6; f >= 1; f--) if (c[f] > c[face]) face = f;
      const keep = dice.filter((x) => x === face);
      const bestNow = Math.max(...scored.map((x) => x.v));
      if (keep.length < 5 && bestNow < 8) scored.push({ move: { kind: "roll", keep }, v: bestNow + 1 });
    }
  }
  const noisy = scored.map((x) => ({ ...x, key: x.v + (rng() - 0.5) * 2 * level.noise }));
  noisy.sort((a, b) => b.key - a.key);
  const [chosen, ...rest] = noisy;
  rest.sort((a, b) => b.v - a.v);
  const ordered = [chosen, ...rest];
  // Turn point values into win chances by adding them to the projected margin.
  const base = winChance(s, seat);
  const toWin = (v: number) => {
    const z = Math.log(base / (1 - base)) + v / (6 + 4.5 * Math.sqrt(openBoxes(s, 0).length + openBoxes(s, 1).length));
    return 1 / (1 + Math.exp(-z));
  };
  return {
    move: chosen.move,
    candidates: ordered.map((x) => ({ move: x.move, visits: 1, winRate: toWin(x.v) })),
    iterations: scored.length,
    values: ordered.map((x) => x.v),
  };
}

export { boxesOf };

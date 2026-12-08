import type { GameResult } from "../../core/game";
import type { Rng } from "../../core/rng";
import type { YachtOptions } from "./options";

/**
 * Yacht for two players. Each turn: roll five dice, re-roll any of them up
 * to twice, then score the dice in one empty box. Dice are kept sorted.
 */
export type Box =
  | "ones" | "twos" | "threes" | "fours" | "fives" | "sixes"
  | "three" | "four" | "full" | "smallStraight" | "littleStraight" | "bigStraight" | "choice" | "yacht";

export const BOX_NAMES: Record<Box, string> = {
  ones: "Ones",
  twos: "Twos",
  threes: "Threes",
  fours: "Fours",
  fives: "Fives",
  sixes: "Sixes",
  three: "Three of a Kind",
  four: "Four of a Kind",
  full: "Full House",
  smallStraight: "Small Straight",
  littleStraight: "Little Straight",
  bigStraight: "Big Straight",
  choice: "Choice",
  yacht: "Yacht",
};

export const UPPER: Box[] = ["ones", "twos", "threes", "fours", "fives", "sixes"];

export function boxesOf(o: YachtOptions): Box[] {
  return o.extraBoxes
    ? [...UPPER, "three", "four", "full", "smallStraight", "littleStraight", "bigStraight", "choice", "yacht"]
    : [...UPPER, "full", "four", "littleStraight", "bigStraight", "choice", "yacht"];
}

export interface YachtState {
  options: YachtOptions;
  /** scores[seat][box] once filled. */
  sheets: Array<Partial<Record<Box, number>>>;
  toMove: 0 | 1;
  /** Current dice (sorted), or null before the first roll of a turn. */
  dice: number[] | null;
  /** Rolls used this turn (1..3). */
  rolls: number;
  ply: number;
}

/**
 * A turn step: the first roll, a re-roll keeping some dice, or scoring a box.
 * `result` holds the dice that came up, so replays are exact.
 */
export type YachtMove =
  | { kind: "roll"; keep: number[]; result: number[] }
  | { kind: "score"; box: Box };

export const PLAYER_NAMES = ["Dark", "Light"] as const;
export const BONUS_AT = 63;
export const BONUS = 35;

export function initialState(options: YachtOptions): YachtState {
  return { options, sheets: [{}, {}], toMove: 0, dice: null, rolls: 0, ply: 0 };
}

const counts = (d: number[]) => {
  const c = [0, 0, 0, 0, 0, 0, 0];
  for (const x of d) c[x]++;
  return c;
};
const sum = (d: number[]) => d.reduce((a, b) => a + b, 0);

/** Points the dice would score in a box. */
export function boxScore(box: Box, d: number[]): number {
  const c = counts(d);
  const max = Math.max(...c);
  switch (box) {
    case "ones": return c[1];
    case "twos": return c[2] * 2;
    case "threes": return c[3] * 3;
    case "fours": return c[4] * 4;
    case "fives": return c[5] * 5;
    case "sixes": return c[6] * 6;
    case "three": return max >= 3 ? sum(d) : 0;
    case "four": {
      const v = c.findIndex((n) => n >= 4);
      return v > 0 ? v * 4 : 0;
    }
    case "full": return c.some((n) => n === 3) && c.some((n) => n === 2) ? sum(d) : 0;
    case "smallStraight": return [[1, 2, 3, 4], [2, 3, 4, 5], [3, 4, 5, 6]].some((r) => r.every((v) => c[v] > 0)) ? 15 : 0;
    case "littleStraight": return [1, 2, 3, 4, 5].every((v) => c[v] === 1) ? 30 : 0;
    case "bigStraight": return [2, 3, 4, 5, 6].every((v) => c[v] === 1) ? 30 : 0;
    case "choice": return sum(d);
    case "yacht": return max === 5 ? 50 : 0;
  }
}

export function openBoxes(s: YachtState, seat: number): Box[] {
  return boxesOf(s.options).filter((b) => s.sheets[seat][b] === undefined);
}

export function upperTotal(sheet: Partial<Record<Box, number>>): number {
  return UPPER.reduce((a, b) => a + (sheet[b] ?? 0), 0);
}

export function total(s: YachtState, seat: number): number {
  const sheet = s.sheets[seat];
  let t = Object.values(sheet).reduce((a, b) => a + (b ?? 0), 0);
  if (s.options.upperBonus && upperTotal(sheet) >= BONUS_AT) t += BONUS;
  return t;
}

export function rollDice(rng: Rng, n: number): number[] {
  return Array.from({ length: n }, () => 1 + Math.floor(rng() * 6));
}

/** The re-roll choices: every distinct sub-multiset of the dice to keep. */
export function keepOptions(d: number[]): number[][] {
  const seen = new Set<string>();
  const out: number[][] = [];
  for (let m = 0; m < 32; m++) {
    const keep = d.filter((_, i) => m & (1 << i));
    const k = keep.join("");
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(keep);
  }
  return out;
}

/** Moves without dice results (the roll fills them in). */
export function legalChoices(s: YachtState): Array<{ kind: "roll"; keep: number[] } | { kind: "score"; box: Box }> {
  if (gameResult(s)) return [];
  if (s.dice === null) return [{ kind: "roll", keep: [] }];
  const out: Array<{ kind: "roll"; keep: number[] } | { kind: "score"; box: Box }> = openBoxes(s, s.toMove).map((box) => ({ kind: "score" as const, box }));
  if (s.rolls < 3) for (const keep of keepOptions(s.dice)) if (keep.length < 5) out.push({ kind: "roll", keep });
  return out;
}

export function applyMove(s: YachtState, mv: YachtMove): YachtState {
  if (mv.kind === "roll") {
    const dice = [...mv.keep, ...mv.result].sort((a, b) => a - b);
    return { ...s, dice, rolls: s.rolls + 1, ply: s.ply + 1 };
  }
  const sheets = s.sheets.map((x) => ({ ...x }));
  sheets[s.toMove][mv.box] = boxScore(mv.box, s.dice!);
  return { ...s, sheets, dice: null, rolls: 0, toMove: (1 - s.toMove) as 0 | 1, ply: s.ply + 1 };
}

export function gameResult(s: YachtState): GameResult | null {
  const n = boxesOf(s.options).length;
  if (Object.keys(s.sheets[1]).length < n) return null;
  const a = total(s, 0);
  const b = total(s, 1);
  if (a === b) return { winner: null, ruleId: "end", reason: `both players scored ${a}` };
  const w = a > b ? 0 : 1;
  return { winner: w, ruleId: "end", reason: `${PLAYER_NAMES[w]} scored ${Math.max(a, b)} to ${Math.min(a, b)}` };
}

export function moveNotation(mv: YachtMove | { kind: "roll"; keep: number[] } | { kind: "score"; box: Box }, first = false): string {
  if (mv.kind === "score") return BOX_NAMES[mv.box];
  if (first) return "roll";
  return mv.keep.length ? `keep ${mv.keep.join("")}` : "re-roll all";
}

export function moveRuleIds(s: YachtState, mv: YachtMove): string[] {
  if (mv.kind === "roll") return s.dice === null ? ["turn"] : ["reroll"];
  const ids = ["score", "boxes"];
  if (s.options.upperBonus && UPPER.includes(mv.box)) ids.push("bonus");
  return ids;
}

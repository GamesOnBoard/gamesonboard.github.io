import type { GameEngine, GameResult, PlayerId } from "../../core/game";
import type { DotsOptions } from "./options";

/**
 * A grid of n x n boxes, (n+1) x (n+1) dots. Dots are named like squares:
 * column letter plus row number, a1 at the bottom-left. Lines are numbered
 * horizontal first (row by row from the bottom), then vertical. Boxes are
 * named after their bottom-left dot. Dark draws first.
 */
export interface DotsState {
  options: DotsOptions;
  n: number;
  lines: boolean[];
  /** Box owner: -1 open, 0 Dark, 1 Light. Index = row * n + col from the bottom-left. */
  owner: number[];
  score: [number, number];
  toMove: PlayerId;
  ply: number;
}

export interface DotsMove {
  line: number;
}

export const PLAYER_NAMES = ["Dark", "Light"] as const;
export const sizeOf = (o: DotsOptions) => (o.big ? 5 : 3);

export const hCount = (n: number) => n * (n + 1);
export const lineCount = (n: number) => 2 * n * (n + 1);

export function dotName(c: number, r: number): string {
  return "abcdef"[c] + String(r + 1);
}

/** The two dots a line joins, as [col, row] pairs. */
export function lineEnds(n: number, line: number): [[number, number], [number, number]] {
  if (line < hCount(n)) {
    const r = Math.floor(line / n);
    const c = line % n;
    return [[c, r], [c + 1, r]];
  }
  const k = line - hCount(n);
  const r = Math.floor(k / (n + 1));
  const c = k % (n + 1);
  return [[c, r], [c, r + 1]];
}

export function lineName(n: number, line: number): string {
  const [a, b] = lineEnds(n, line);
  return `${dotName(a[0], a[1])}-${dotName(b[0], b[1])}`;
}

export function parseLine(n: number, name: string): number {
  for (let i = 0; i < lineCount(n); i++) if (lineName(n, i) === name) return i;
  throw new Error(`Bad line ${name}`);
}

export const boxName = (n: number, b: number) => dotName(b % n, Math.floor(b / n));

/** The four lines around box b: bottom, top, left, right. */
const SIDES_CACHE = new Map<number, number[][]>();
export function boxSides(n: number): number[][] {
  if (!SIDES_CACHE.has(n)) {
    const out: number[][] = [];
    for (let r = 0; r < n; r++)
      for (let c = 0; c < n; c++) {
        const v = (rr: number, cc: number) => hCount(n) + rr * (n + 1) + cc;
        out.push([r * n + c, (r + 1) * n + c, v(r, c), v(r, c + 1)]);
      }
    SIDES_CACHE.set(n, out);
  }
  return SIDES_CACHE.get(n)!;
}

/** Boxes that a line borders (one or two). */
const BOXES_OF = new Map<number, number[][]>();
export function boxesOfLine(n: number): number[][] {
  if (!BOXES_OF.has(n)) {
    const out: number[][] = Array.from({ length: lineCount(n) }, () => []);
    boxSides(n).forEach((sides, b) => sides.forEach((l) => out[l].push(b)));
    BOXES_OF.set(n, out);
  }
  return BOXES_OF.get(n)!;
}

export const sidesDrawn = (s: Pick<DotsState, "n" | "lines">, b: number) => boxSides(s.n)[b].filter((l) => s.lines[l]).length;

export function isBorder(n: number, line: number): boolean {
  return boxesOfLine(n)[line].length === 1;
}

export function initialState(options: DotsOptions): DotsState {
  const n = sizeOf(options);
  const lines = new Array(lineCount(n)).fill(false);
  if (options.border) for (let i = 0; i < lines.length; i++) if (isBorder(n, i)) lines[i] = true;
  return { options, n, lines, owner: new Array(n * n).fill(-1), score: [0, 0], toMove: 0, ply: 0 };
}

export function customState(options: DotsOptions, drawn: string[], toMove: PlayerId): DotsState {
  const s = initialState(options);
  for (const name of drawn) s.lines[parseLine(s.n, name)] = true;
  s.toMove = toMove;
  return s;
}

export function gameResult(s: DotsState): GameResult | null {
  if (s.lines.some((x) => !x)) return null;
  const [a, b] = s.score;
  if (a === b) return { winner: null, ruleId: "end", reason: `every box is claimed and it is ${a} each` };
  const w: PlayerId = a > b ? 0 : 1;
  return { winner: w, ruleId: "end", reason: `every box is claimed: ${PLAYER_NAMES[w]} has ${Math.max(a, b)} to ${Math.min(a, b)}` };
}

export function legalMoves(s: DotsState): DotsMove[] {
  const out: DotsMove[] = [];
  for (let i = 0; i < s.lines.length; i++) if (!s.lines[i]) out.push({ line: i });
  return out;
}

/** Boxes this line would complete. */
export function completes(s: DotsState, line: number): number[] {
  return boxesOfLine(s.n)[line].filter((b) => sidesDrawn(s, b) === 3);
}

export function applyMove(s: DotsState, mv: DotsMove): DotsState {
  const done = completes(s, mv.line);
  const lines = s.lines.slice();
  lines[mv.line] = true;
  const owner = s.owner.slice();
  const score: [number, number] = [s.score[0], s.score[1]];
  for (const b of done) {
    owner[b] = s.toMove;
    score[s.toMove]++;
  }
  return { ...s, lines, owner, score, toMove: done.length ? s.toMove : ((1 - s.toMove) as PlayerId), ply: s.ply + 1 };
}

/** A "safe" line gives no box a third side, so it hands nothing to the opponent. */
export function isSafe(s: DotsState, line: number): boolean {
  return !s.lines[line] && completes(s, line).length === 0 && boxesOfLine(s.n)[line].every((b) => sidesDrawn(s, b) < 2);
}

export function safeLines(s: DotsState): number[] {
  const out: number[] = [];
  for (let i = 0; i < s.lines.length; i++) if (isSafe(s, i)) out.push(i);
  return out;
}

/** How many boxes the player to move can take in a row by always closing a box. */
export function greedyTake(s: DotsState): number[] {
  let t = s;
  const taken: number[] = [];
  for (;;) {
    let line = -1;
    for (let i = 0; i < t.lines.length && line < 0; i++) if (!t.lines[i] && completes(t, i).length) line = i;
    if (line < 0) return taken;
    taken.push(...completes(t, line));
    t = applyMove(t, { line });
  }
}

export function moveRuleIds(s: DotsState, mv: DotsMove): string[] {
  const ids = ["draw"];
  if (s.ply === 0) ids.unshift("setup");
  if (completes(s, mv.line).length) ids.push("claim");
  return ids;
}

/** Rough chance that `player` wins, 0..1. Weights are first guesses, to tune. */
export function heuristic(s: DotsState, player: PlayerId): number {
  const foe = (1 - player) as PlayerId;
  let z = 0.45 * (s.score[player] - s.score[foe]);
  const open = greedyTake(s).length;
  z += (s.toMove === player ? 0.35 : -0.35) * open;
  return 1 / (1 + Math.exp(-z));
}

/** Playout policy: take a box when one is open, else draw a safe line, else anything. */
export function playoutMove(s: DotsState, rng: () => number): DotsMove {
  const free: number[] = [];
  const safe: number[] = [];
  for (let i = 0; i < s.lines.length; i++) {
    if (s.lines[i]) continue;
    const boxes = boxesOfLine(s.n)[i];
    let worst = 0;
    for (const b of boxes) worst = Math.max(worst, sidesDrawn(s, b));
    if (worst === 3) return { line: i };
    free.push(i);
    if (worst < 2) safe.push(i);
  }
  const pool = safe.length ? safe : free;
  return { line: pool[Math.floor(rng() * pool.length)] };
}

export const dotsEngine: GameEngine<DotsState, DotsMove> = {
  gameId: "dots",
  currentPlayer: (s) => s.toMove,
  legalMoves: (s) => (gameResult(s) ? [] : legalMoves(s)),
  apply: applyMove,
  result: gameResult,
  moveKey: (mv) => String(mv.line),
  ruleIds: moveRuleIds,
  heuristic,
  playoutMove,
};

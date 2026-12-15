import type { GameEngine, GameResult, PlayerId } from "../../core/game";
import type { GomokuOptions } from "./options";

/**
 * Points are numbered row by row from the top-left (index = row * n + col).
 * Names: column letter plus row number from 1 at the bottom (a1 bottom-left).
 * Cells: 0 empty, 1 Black, 2 White. Black plays first.
 */
export interface GomokuState {
  options: GomokuOptions;
  n: number;
  board: Array<0 | 1 | 2>;
  toMove: PlayerId;
  ply: number;
  /** Last point played, or -1. */
  last: number;
}

export interface GomokuMove {
  pt: number;
}

export const PLAYER_NAMES = ["Black", "White"] as const;
export const LETTERS = "abcdefghijklmnopqrs";
const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]] as const;

export const sizeOf = (o: GomokuOptions) => (o.big ? 19 : 15);
export const mark = (p: PlayerId): 1 | 2 => (p === 0 ? 1 : 2);

export function pointName(n: number, pt: number): string {
  return LETTERS[pt % n] + String(n - Math.floor(pt / n));
}

export function parsePoint(n: number, name: string): number {
  return (n - Number(name.slice(1))) * n + LETTERS.indexOf(name[0]);
}

export function initialState(options: GomokuOptions): GomokuState {
  const n = sizeOf(options);
  return { options, n, board: new Array(n * n).fill(0), toMove: 0, ply: 0, last: -1 };
}

export function customState(options: GomokuOptions, stones: Record<string, "d" | "l">, toMove: PlayerId): GomokuState {
  const s = initialState(options);
  for (const [k, v] of Object.entries(stones)) s.board[parsePoint(s.n, k)] = v === "d" ? 1 : 2;
  s.toMove = toMove;
  s.ply = Object.keys(stones).length;
  return s;
}

/** The run of `m` stones through pt along one direction (pt counted as `m`). */
function runThrough(board: ArrayLike<number>, n: number, pt: number, m: number, dr: number, dc: number): number[] {
  const r0 = Math.floor(pt / n);
  const c0 = pt % n;
  const out = [pt];
  for (const sgn of [1, -1]) {
    let r = r0 + sgn * dr;
    let c = c0 + sgn * dc;
    while (r >= 0 && r < n && c >= 0 && c < n && board[r * n + c] === m) {
      out.push(r * n + c);
      r += sgn * dr;
      c += sgn * dc;
    }
  }
  return out;
}

/** A winning line through pt if a stone of `m` stands (or would stand) there. */
export function winLine(board: ArrayLike<number>, n: number, pt: number, m: number, exact: boolean): number[] | null {
  for (const [dr, dc] of DIRS) {
    const run = runThrough(board, n, pt, m, dr, dc);
    if (exact ? run.length === 5 : run.length >= 5) return run.sort((a, b) => a - b);
  }
  return null;
}

export function gameResult(s: GomokuState): GameResult | null {
  if (s.last >= 0) {
    const m = s.board[s.last];
    if (winLine(s.board, s.n, s.last, m, s.options.exactFive)) {
      const w = (m === 1 ? 0 : 1) as PlayerId;
      return { winner: w, ruleId: "win", reason: `${PLAYER_NAMES[w]} made five in a row` };
    }
  }
  if (s.ply >= s.n * s.n) return { winner: null, ruleId: "draw", reason: "the board is full with no five in a row" };
  return null;
}

export function legalMoves(s: GomokuState): GomokuMove[] {
  if (gameResult(s)) return [];
  const out: GomokuMove[] = [];
  for (let i = 0; i < s.board.length; i++) if (s.board[i] === 0) out.push({ pt: i });
  return out;
}

export function applyMove(s: GomokuState, mv: GomokuMove): GomokuState {
  const board = s.board.slice();
  board[mv.pt] = mark(s.toMove);
  return { options: s.options, n: s.n, board, toMove: (1 - s.toMove) as PlayerId, ply: s.ply + 1, last: mv.pt };
}

/** Empty points within `d` steps of any stone (the centre on an empty board). */
export function nearStones(s: GomokuState, d = 2): number[] {
  const n = s.n;
  if (s.ply === 0) return [Math.floor(n / 2) * n + Math.floor(n / 2)];
  const seen = new Uint8Array(n * n);
  const out: number[] = [];
  for (let i = 0; i < s.board.length; i++) {
    if (!s.board[i]) continue;
    const r0 = Math.floor(i / n);
    const c0 = i % n;
    for (let r = Math.max(0, r0 - d); r <= Math.min(n - 1, r0 + d); r++)
      for (let c = Math.max(0, c0 - d); c <= Math.min(n - 1, c0 + d); c++) {
        const j = r * n + c;
        if (!s.board[j] && !seen[j]) {
          seen[j] = 1;
          out.push(j);
        }
      }
  }
  return out;
}

/** Empty points where `m` would win at once. */
export function winningPoints(s: GomokuState, m: number): number[] {
  return nearStones(s, 1).filter((pt) => winLine(s.board, s.n, pt, m, s.options.exactFive));
}

/** Open threes for `m`: three in a row with both ends open and room to make an open four. */
export function openThrees(s: GomokuState, m: number): number[][] {
  const n = s.n;
  const found: number[][] = [];
  const key = new Set<string>();
  for (let i = 0; i < s.board.length; i++) {
    if (s.board[i] !== m) continue;
    for (const [dr, dc] of DIRS) {
      const run = runThrough(s.board, n, i, m, dr, dc).sort((a, b) => a - b);
      if (run.length !== 3) continue;
      const k = `${run.join(",")}`;
      if (key.has(k)) continue;
      key.add(k);
      const step = dr * n + dc;
      const ends = [run[0] - step, run[2] + step];
      const ok = ends.every((e) => {
        const r = Math.floor(e / n);
        const c = e % n;
        const rr = Math.floor((e === ends[0] ? run[0] : run[2]) / n);
        const cc = (e === ends[0] ? run[0] : run[2]) % n;
        return e >= 0 && e < n * n && Math.abs(r - rr) <= 1 && Math.abs(c - cc) <= 1 && s.board[e] === 0;
      });
      if (ok) found.push(run);
    }
  }
  return found;
}

export function moveNotation(s: { n: number }, mv: GomokuMove): string {
  return pointName(s.n, mv.pt);
}

export function moveRuleIds(s: GomokuState, mv: GomokuMove): string[] {
  const ids = ["place"];
  if (s.ply === 0) ids.unshift("setup");
  if (winLine(s.board, s.n, mv.pt, mark(s.toMove), s.options.exactFive)) ids.push("win");
  return ids;
}

const RUN_SCORE = [0, 2, 10, 60, 400, 3000];

/** How much a stone on `pt` would add for `m`: longer and more open runs score more. */
function lineValue(board: ArrayLike<number>, n: number, pt: number, m: number): number {
  const r0 = Math.floor(pt / n);
  const c0 = pt % n;
  let total = 0;
  for (const [dr, dc] of DIRS) {
    let run = 1;
    let open = 0;
    for (const sgn of [1, -1]) {
      let r = r0 + sgn * dr;
      let c = c0 + sgn * dc;
      while (r >= 0 && r < n && c >= 0 && c < n && board[r * n + c] === m) {
        run++;
        r += sgn * dr;
        c += sgn * dc;
      }
      if (r >= 0 && r < n && c >= 0 && c < n && board[r * n + c] === 0) open++;
    }
    if (run >= 5) total += RUN_SCORE[5];
    else if (open > 0) total += RUN_SCORE[run] * (open === 2 ? 2 : 1);
  }
  return total;
}

/** Points ranked by attack value plus defence value. */
function ranked(s: GomokuState): number[] {
  const me = mark(s.toMove);
  return nearStones(s, s.ply < 4 ? 1 : 2)
    .map((pt) => ({ pt, v: lineValue(s.board, s.n, pt, me) + 0.9 * lineValue(s.board, s.n, pt, 3 - me) }))
    .sort((a, b) => b.v - a.v)
    .map((x) => x.pt);
}

/** Search shortlist: an immediate win, else a forced block, else the best-looking points. */
export function searchMoves(s: GomokuState): GomokuMove[] {
  const me = mark(s.toMove);
  const win = winningPoints(s, me);
  if (win.length) return [{ pt: win[0] }];
  const block = winningPoints(s, 3 - me);
  if (block.length) return block.map((pt) => ({ pt }));
  return ranked(s).slice(0, 12).map((pt) => ({ pt }));
}

export function playoutMove(s: GomokuState, rng: () => number): GomokuMove {
  const list = searchMoves(s);
  return list[Math.floor(rng() * Math.min(3, list.length))];
}

/** Rough chance that `player` wins, 0..1. Counts open windows of five; weights are guesses. */
export function heuristic(s: GomokuState, player: PlayerId): number {
  const n = s.n;
  const me = mark(player);
  // A window already full of one colour only exists inside a line of six or
  // more under the exact-five rule, where it cannot win: it counts nothing.
  const W = [0, 0.01, 0.05, 0.25, 1.2, 0];
  let z = 0;
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++)
      for (const [dr, dc] of DIRS) {
        const er = r + 4 * dr;
        const ec = c + 4 * dc;
        if (er >= n || ec < 0 || ec >= n) continue;
        let a = 0;
        let b = 0;
        for (let k = 0; k < 5; k++) {
          const v = s.board[(r + k * dr) * n + c + k * dc];
          if (v === me) a++;
          else if (v) b++;
        }
        if (a && !b) z += W[a];
        else if (b && !a) z -= W[b];
      }
  // The side to move gets the next stone.
  z += s.toMove === player ? 0.3 : -0.3;
  return 1 / (1 + Math.exp(-z * 0.6));
}

export const gomokuEngine: GameEngine<GomokuState, GomokuMove> = {
  gameId: "gomoku",
  currentPlayer: (s) => s.toMove,
  legalMoves,
  apply: applyMove,
  result: gameResult,
  moveKey: (mv) => String(mv.pt),
  ruleIds: moveRuleIds,
  heuristic,
  playoutMove,
  searchMoves,
};

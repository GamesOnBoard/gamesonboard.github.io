import type { GameEngine, GameResult, PlayerId } from "../../core/game";
import type { ReversiOptions } from "./options";

/**
 * Squares are numbered row by row from the top-left (index = row * n + col).
 * Names follow the checkers convention: a1 is bottom-left. Cells: 0 empty,
 * 1 Black, 2 White. Black moves first.
 */
export interface ReversiState {
  options: ReversiOptions;
  n: number;
  board: Array<0 | 1 | 2>;
  toMove: PlayerId;
  ply: number;
}

/** A disc placed on `sq`, or a pass (sq = -1) when no placement is legal. */
export interface ReversiMove {
  sq: number;
}

export const PLAYER_NAMES = ["Black", "White"] as const;
const DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]] as const;

export const sizeOf = (o: ReversiOptions) => (o.small ? 6 : 8);
export const mark = (p: PlayerId): 1 | 2 => (p === 0 ? 1 : 2);

export function squareName(n: number, sq: number): string {
  return "abcdefgh"[sq % n] + String(n - Math.floor(sq / n));
}

export function parseSquare(n: number, name: string): number {
  const c = "abcdefgh".indexOf(name[0]);
  const r = n - Number(name.slice(1));
  return r * n + c;
}

export function centreSquares(n: number): number[] {
  const h = n / 2;
  return [(h - 1) * n + h - 1, (h - 1) * n + h, h * n + h - 1, h * n + h];
}

export function initialState(options: ReversiOptions): ReversiState {
  const n = sizeOf(options);
  const board: Array<0 | 1 | 2> = new Array(n * n).fill(0);
  if (!options.emptyStart) {
    const [tl, tr, bl, br] = centreSquares(n);
    board[tl] = 2;
    board[br] = 2;
    board[tr] = 1;
    board[bl] = 1;
  }
  return { options, n, board, toMove: 0, ply: 0 };
}

export function customState(options: ReversiOptions, pieces: Record<string, "d" | "l">, toMove: PlayerId): ReversiState {
  const s = initialState({ ...options, emptyStart: true });
  s.options = options;
  for (const [name, p] of Object.entries(pieces)) s.board[parseSquare(s.n, name)] = p === "d" ? 1 : 2;
  s.toMove = toMove;
  s.ply = 10;
  return s;
}

/** Still placing the first four centre discs (empty-centre start only). */
export function inOpening(s: ReversiState): boolean {
  return s.options.emptyStart && centreSquares(s.n).some((x) => s.board[x] === 0);
}

/** Opposing discs that a disc of `m` on `sq` would flip, grouped by direction. */
export function flipsFor(board: ArrayLike<number>, n: number, sq: number, m: number): number[][] {
  if (board[sq] !== 0) return [];
  const foe = 3 - m;
  const r0 = Math.floor(sq / n);
  const c0 = sq % n;
  const out: number[][] = [];
  for (const [dr, dc] of DIRS) {
    const run: number[] = [];
    let r = r0 + dr;
    let c = c0 + dc;
    while (r >= 0 && r < n && c >= 0 && c < n && board[r * n + c] === foe) {
      run.push(r * n + c);
      r += dr;
      c += dc;
    }
    if (run.length && r >= 0 && r < n && c >= 0 && c < n && board[r * n + c] === m) out.push(run);
  }
  return out;
}

/** Squares where `p` may place a disc (ignoring whose turn it is). */
export function placements(s: ReversiState, p: PlayerId): number[] {
  if (inOpening(s)) return centreSquares(s.n).filter((x) => s.board[x] === 0);
  const m = mark(p);
  const out: number[] = [];
  for (let i = 0; i < s.board.length; i++) if (s.board[i] === 0 && flipsFor(s.board, s.n, i, m).length) out.push(i);
  return out;
}

export function count(s: ReversiState, p: PlayerId): number {
  const m = mark(p);
  let k = 0;
  for (const c of s.board) if (c === m) k++;
  return k;
}

export function gameResult(s: ReversiState): GameResult | null {
  if (inOpening(s)) return null;
  if (placements(s, 0).length || placements(s, 1).length) return null;
  const d = count(s, 0);
  const l = count(s, 1);
  const full = s.board.every((c) => c !== 0);
  const why = full ? "the board is full" : "neither player can place a disc";
  if (d === l) return { winner: null, ruleId: "end", reason: `${why} and the discs are level, ${d} each` };
  const w: PlayerId = d > l ? 0 : 1;
  return { winner: w, ruleId: "end", reason: `${why}: ${PLAYER_NAMES[w]} has ${Math.max(d, l)} discs to ${Math.min(d, l)}` };
}

export function legalMoves(s: ReversiState): ReversiMove[] {
  if (gameResult(s)) return [];
  const sqs = placements(s, s.toMove);
  return sqs.length ? sqs.map((sq) => ({ sq })) : [{ sq: -1 }];
}

export function applyMove(s: ReversiState, mv: ReversiMove): ReversiState {
  const board = s.board.slice();
  if (mv.sq >= 0) {
    const m = mark(s.toMove);
    if (!inOpening(s)) for (const run of flipsFor(board, s.n, mv.sq, m)) for (const x of run) board[x] = m;
    board[mv.sq] = m;
  }
  return { options: s.options, n: s.n, board, toMove: (1 - s.toMove) as PlayerId, ply: s.ply + 1 };
}

export function moveNotation(s: { n: number }, mv: ReversiMove): string {
  return mv.sq < 0 ? "pass" : squareName(s.n, mv.sq);
}

export function corners(n: number): number[] {
  return [0, n - 1, n * (n - 1), n * n - 1];
}

/** The diagonal neighbour of a corner ("X-square"), risky while that corner is empty. */
export function xSquareCorner(n: number, sq: number): number | null {
  const pairs: Array<[number, number]> = [
    [n + 1, 0],
    [n + n - 2, n - 1],
    [n * (n - 2) + 1, n * (n - 1)],
    [n * (n - 1) - 2, n * n - 1],
  ];
  for (const [x, c] of pairs) if (x === sq) return c;
  return null;
}

export function isEdge(n: number, sq: number): boolean {
  const r = Math.floor(sq / n);
  const c = sq % n;
  return r === 0 || c === 0 || r === n - 1 || c === n - 1;
}

export function moveRuleIds(s: ReversiState, mv: ReversiMove): string[] {
  if (mv.sq < 0) return ["pass"];
  const ids = inOpening(s) ? ["opening"] : ["place", "flip"];
  if (s.ply === 0) ids.unshift("setup");
  return ids;
}

/** Rough chance that `player` wins, 0..1. Weights are first guesses, to tune. */
export function heuristic(s: ReversiState, player: PlayerId): number {
  const foe = (1 - player) as PlayerId;
  const me = mark(player);
  const them = mark(foe);
  let cornerDiff = 0;
  for (const c of corners(s.n)) cornerDiff += s.board[c] === me ? 1 : s.board[c] === them ? -1 : 0;
  const filled = s.board.filter((c) => c !== 0).length / s.board.length;
  const discDiff = (count(s, player) - count(s, foe)) / Math.max(1, s.board.length);
  const mob = placements(s, player).length - placements(s, foe).length;
  // X-squares next to an empty corner usually hand that corner over.
  let xDiff = 0;
  for (let x = 0; x < s.board.length; x++) {
    if (s.board[x] === 0) continue;
    const c = xSquareCorner(s.n, x);
    if (c !== null && s.board[c] === 0) xDiff += s.board[x] === me ? 1 : -1;
  }
  const z = 0.9 * cornerDiff - 0.35 * xDiff + 0.08 * mob + discDiff * 12 * filled * filled;
  return 1 / (1 + Math.exp(-z));
}

export const reversiEngine: GameEngine<ReversiState, ReversiMove> = {
  gameId: "reversi",
  currentPlayer: (s) => s.toMove,
  legalMoves,
  apply: applyMove,
  result: gameResult,
  moveKey: (mv) => String(mv.sq),
  ruleIds: moveRuleIds,
  heuristic,
};

import type { GameEngine, GameResult, PlayerId } from "../../core/game";
import type { HalmaOptions } from "./options";

/**
 * The six-pointed star of 121 holes, in axial hex coordinates (q, r) with
 * r from -8 (top point) to 8 (bottom point). Dark starts in the bottom point
 * and races to the top; Light the reverse. Holes are named by row (1 at the
 * bottom tip, 17 at the top) and a letter for the vertical line they sit on
 * (a far left, m centre, y far right); neighbours in a row are two letters apart.
 */
export interface HalmaState {
  options: HalmaOptions;
  /** Indexed like CELLS: 0 empty, 1 Dark, 2 Light. */
  board: number[];
  toMove: PlayerId;
  ply: number;
}

export interface HalmaMove {
  from: number;
  to: number;
  /** Holes landed on, from start to finish (empty for a step). */
  path: number[];
}

export const PLAYER_NAMES = ["Dark", "Light"] as const;
export const MAX_PLIES = 400;

export interface Cell {
  q: number;
  r: number;
  name: string;
}

function buildCells(): Cell[] {
  const out: Cell[] = [];
  for (let r = -8; r <= 8; r++) {
    const row: Array<{ q: number; r: number }> = [];
    for (let q = -8; q <= 8; q++) {
      const s = -q - r;
      const a = q <= 4 && r <= 4 && s <= 4;
      const b = q >= -4 && r >= -4 && s >= -4;
      if (a || b) row.push({ q, r });
    }
    // Letters follow vertical lines across the star: a is the far left, m the centre, y the far right.
    row.forEach((c) => out.push({ ...c, name: "abcdefghijklmnopqrstuvwxy"[2 * c.q + c.r + 12] + String(9 - c.r) }));
  }
  return out;
}

export const CELLS = buildCells();
const INDEX = new Map(CELLS.map((c, i) => [`${c.q},${c.r}`, i]));
export const cellAt = (q: number, r: number) => INDEX.get(`${q},${r}`) ?? -1;
export const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]] as const;
export const NAMES = CELLS.map((c) => c.name);
export const parseCell = (name: string) => NAMES.indexOf(name);

/** Rows of a player's home point, counted from the tip. */
export const depth = (o: HalmaOptions) => (o.small ? 3 : 4);

/** Holes of the bottom (Dark's start) or top (Light's start) point. */
export function home(p: PlayerId, o: HalmaOptions): number[] {
  const d = depth(o);
  return CELLS.map((c, i) => [c, i] as const)
    .filter(([c]) => (p === 0 ? c.r >= 9 - d : c.r <= -(9 - d)))
    .map(([, i]) => i);
}

export const target = (p: PlayerId, o: HalmaOptions) => home((1 - p) as PlayerId, o);

/** The four side points, where a move may pass through but not stop. */
const SIDE = CELLS.map((c) => {
  const s = -c.q - c.r;
  return Math.abs(c.r) <= 4 && (Math.abs(c.q) > 4 || Math.abs(s) > 4);
});

export function initialState(options: HalmaOptions): HalmaState {
  const board = new Array(CELLS.length).fill(0);
  for (const i of home(0, options)) board[i] = 1;
  for (const i of home(1, options)) board[i] = 2;
  return { options, board, toMove: 0, ply: 0 };
}

export function customState(options: HalmaOptions, pegs: Record<string, "d" | "l">, toMove: PlayerId): HalmaState {
  const board = new Array(CELLS.length).fill(0);
  for (const [k, v] of Object.entries(pegs)) board[parseCell(k)] = v === "d" ? 1 : 2;
  return { options, board, toMove, ply: 10 };
}

/** Landing holes reachable from `from` by one hop. */
function hopsFrom(board: number[], from: number, long: boolean): number[] {
  const { q, r } = CELLS[from];
  const out: number[] = [];
  for (const [dq, dr] of DIRS) {
    if (!long) {
      const mid = cellAt(q + dq, r + dr);
      const land = cellAt(q + 2 * dq, r + 2 * dr);
      if (mid >= 0 && land >= 0 && board[mid] && !board[land]) out.push(land);
      continue;
    }
    // Long hop: k empty holes, a peg, k empty holes, then land.
    let k = 1;
    let pivot = -1;
    for (;; k++) {
      const c = cellAt(q + k * dq, r + k * dr);
      if (c < 0) break;
      if (board[c]) {
        pivot = k;
        break;
      }
    }
    if (pivot < 0) continue;
    let ok = true;
    for (let j = pivot + 1; j < 2 * pivot; j++) {
      const c = cellAt(q + j * dq, r + j * dr);
      if (c < 0 || board[c]) ok = false;
    }
    const land = cellAt(q + 2 * pivot * dq, r + 2 * pivot * dr);
    if (ok && land >= 0 && !board[land]) out.push(land);
  }
  return out;
}

export function movesFor(s: HalmaState, p: PlayerId): HalmaMove[] {
  const m = p === 0 ? 1 : 2;
  const out: HalmaMove[] = [];
  const canStop = (i: number) => !SIDE[i];
  for (let from = 0; from < CELLS.length; from++) {
    if (s.board[from] !== m) continue;
    const { q, r } = CELLS[from];
    for (const [dq, dr] of DIRS) {
      const to = cellAt(q + dq, r + dr);
      if (to >= 0 && !s.board[to] && canStop(to)) out.push({ from, to, path: [] });
    }
    // Hop chains: breadth-first, the peg lifted from its hole.
    const board = s.board.slice();
    board[from] = 0;
    const prev = new Map<number, number>([[from, -1]]);
    const queue = [from];
    while (queue.length) {
      const x = queue.shift()!;
      for (const y of hopsFrom(board, x, s.options.longHops)) {
        if (prev.has(y)) continue;
        prev.set(y, x);
        queue.push(y);
        if (canStop(y)) {
          const path: number[] = [];
          for (let z = y; z !== from; z = prev.get(z)!) path.unshift(z);
          out.push({ from, to: y, path });
        }
      }
    }
  }
  return out;
}

export function inTarget(s: HalmaState, p: PlayerId): number {
  const m = p === 0 ? 1 : 2;
  return target(p, s.options).filter((i) => s.board[i] === m).length;
}

/** Rows a peg of p still has to travel to reach the far tip. */
export function rowsLeft(p: PlayerId, i: number): number {
  return p === 0 ? CELLS[i].r + 8 : 8 - CELLS[i].r;
}

export function distance(s: HalmaState, p: PlayerId): number {
  const m = p === 0 ? 1 : 2;
  const tgt = target(p, s.options);
  const goal = tgt.length;
  let d = 0;
  for (let i = 0; i < CELLS.length; i++) if (s.board[i] === m) d += rowsLeft(p, i);
  // The best case is the target point filled: subtract its own depth sum.
  let best = 0;
  for (const i of tgt) best += rowsLeft(p, i);
  void goal;
  return d - best;
}

export function gameResult(s: HalmaState): GameResult | null {
  for (const p of [0, 1] as const) {
    const tgt = target(p, s.options);
    const mine = inTarget(s, p);
    // Full point with at least one of your pegs: opposing pegs left there cannot block a win.
    if (mine > 0 && tgt.every((i) => s.board[i] !== 0)) {
      return { winner: p, ruleId: "win", reason: `${PLAYER_NAMES[p]} filled the opposite point` };
    }
  }
  if (s.ply >= MAX_PLIES) {
    const d0 = distance(s, 0);
    const d1 = distance(s, 1);
    if (d0 === d1) return { winner: null, ruleId: "draw", reason: "the game hit the length limit with both sides equally far from home" };
    const w: PlayerId = d0 < d1 ? 0 : 1;
    return { winner: w, ruleId: "draw", reason: `the game hit the length limit and ${PLAYER_NAMES[w]} was closer to home` };
  }
  return null;
}

export function legalMoves(s: HalmaState): HalmaMove[] {
  return gameResult(s) ? [] : movesFor(s, s.toMove);
}

export function applyMove(s: HalmaState, mv: HalmaMove): HalmaState {
  const board = s.board.slice();
  board[mv.to] = board[mv.from];
  board[mv.from] = 0;
  return { options: s.options, board, toMove: (1 - s.toMove) as PlayerId, ply: s.ply + 1 };
}

export function moveNotation(mv: HalmaMove): string {
  return mv.path.length ? [mv.from, ...mv.path].map((i) => NAMES[i]).join("x") : `${NAMES[mv.from]}-${NAMES[mv.to]}`;
}

export function moveRuleIds(s: HalmaState, mv: HalmaMove): string[] {
  const ids = [mv.path.length ? "hop" : "step"];
  if (s.ply === 0) ids.unshift("setup");
  return ids;
}

/** Rows gained by a move for the mover. */
export const gain = (p: PlayerId, mv: HalmaMove) => rowsLeft(p, mv.from) - rowsLeft(p, mv.to);

/** Playout policy: usually the move that gains the most rows, sometimes a random forward one. */
export function playoutMove(s: HalmaState, rng: () => number): HalmaMove {
  const moves = legalMoves(s);
  const p = s.toMove;
  let best = moves[0];
  let bestV = -Infinity;
  for (const m of moves) {
    // Prefer gains, and pulling up the rearmost pegs a little.
    const v = gain(p, m) + 0.05 * rowsLeft(p, m.from) + rng() * 0.9;
    if (v > bestV) {
      bestV = v;
      best = m;
    }
  }
  return best;
}

/** Search shortlist: forward or sideways moves (backward moves rarely help). */
export function searchMoves(s: HalmaState): HalmaMove[] {
  const all = legalMoves(s);
  const fwd = all.filter((m) => gain(s.toMove, m) >= 0);
  const pool = fwd.length ? fwd : all;
  return pool.sort((a, b) => gain(s.toMove, b) - gain(s.toMove, a)).slice(0, 24);
}

/** Rough chance that `player` wins, 0..1, from the race count. */
export function heuristic(s: HalmaState, player: PlayerId): number {
  const foe = (1 - player) as PlayerId;
  const lead = distance(s, foe) - distance(s, player) + (s.toMove === player ? 2 : -2);
  return 1 / (1 + Math.exp(-lead / 6));
}

export const halmaEngine: GameEngine<HalmaState, HalmaMove> = {
  gameId: "halma",
  currentPlayer: (s) => s.toMove,
  legalMoves,
  apply: applyMove,
  result: gameResult,
  moveKey: (mv) => `${mv.from}>${mv.to}`,
  ruleIds: moveRuleIds,
  heuristic,
  playoutMove,
  searchMoves,
};

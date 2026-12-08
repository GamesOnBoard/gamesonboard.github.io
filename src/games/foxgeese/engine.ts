import type { GameEngine, GameResult, PlayerId } from "../../core/game";
import type { FoxGeeseOptions } from "./options";

/**
 * Fox and Geese on the 33-point cross board. cell = row * 7 + col on a 7x7
 * grid; only points with row or column in 2..4 exist. Row 0 is the top.
 * Names: column letter a..g plus row 1..7 counted from the bottom.
 * Geese (seat 0) start at the top and move first; the fox (seat 1) starts
 * in the centre. Values: 0 empty, 1 goose, 2 fox.
 */
export interface FoxGeeseState {
  options: FoxGeeseOptions;
  cells: number[];
  toMove: PlayerId;
  ply: number;
  /** Geese at the start, so we can count captures. */
  startGeese: number;
  /** Positions since the last capture or forward goose move, for the repetition draw. */
  keys: string[];
}

/** A goose step (path of two points) or a fox move: a step, or a chain of jumps (path of 2+ points). */
export interface FoxGeeseMove {
  path: number[];
}

export const PLAYER_NAMES = ["Geese", "Fox"] as const;
export const MAX_PLIES = 300;
/** The fox wins once fewer than this many geese remain: they can no longer trap it. */
export const GEESE_NEEDED = 9;

export const onBoard = (c: number) => {
  const r = Math.floor(c / 7);
  const k = c % 7;
  return c >= 0 && c < 49 && ((r >= 2 && r <= 4) || (k >= 2 && k <= 4));
};
export const POINTS = Array.from({ length: 49 }, (_, i) => i).filter(onBoard);
export const cellName = (c: number) => "abcdefg"[c % 7] + String(7 - Math.floor(c / 7));
export const parseCell = (n: string) => (7 - Number(n.slice(1))) * 7 + "abcdefg".indexOf(n[0]);

const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1]] as const;

/** Directions available from a point: diagonals only from points where row + col is even, as drawn. */
export function dirsFrom(o: FoxGeeseOptions, c: number): (readonly [number, number])[] {
  const r = Math.floor(c / 7);
  const k = c % 7;
  return DIRS.filter(([dr, dc]) => (dr === 0 || dc === 0 || (o.diagonals && (r + k) % 2 === 0)) && onBoard((r + dr) * 7 + k + dc) && r + dr >= 0 && r + dr < 7 && k + dc >= 0 && k + dc < 7);
}

const step = (c: number, [dr, dc]: readonly [number, number], n = 1) => {
  const r = Math.floor(c / 7) + dr * n;
  const k = (c % 7) + dc * n;
  return r >= 0 && r < 7 && k >= 0 && k < 7 && onBoard(r * 7 + k) ? r * 7 + k : -1;
};

export function initialState(options: FoxGeeseOptions): FoxGeeseState {
  const cells = new Array(49).fill(0);
  for (const c of POINTS) {
    const r = Math.floor(c / 7);
    if (r <= 2) cells[c] = 1;
    if (options.seventeen && r === 3 && (c % 7 <= 1 || c % 7 >= 5)) cells[c] = 1;
  }
  cells[24] = 2;
  const startGeese = cells.filter((v) => v === 1).length;
  return { options, cells, toMove: 0, ply: 0, startGeese, keys: [positionKey(cells, 0)] };
}

const positionKey = (cells: number[], toMove: PlayerId) => cells.join("") + toMove;

export function customState(options: FoxGeeseOptions, rows: string[], toMove: PlayerId, startGeese = 13): FoxGeeseState {
  const cells = new Array(49).fill(0);
  rows.forEach((row, r) => [...row].forEach((ch, k) => (cells[r * 7 + k] = ch === "g" ? 1 : ch === "F" ? 2 : 0)));
  return { options, cells, toMove, ply: 0, startGeese, keys: [positionKey(cells, toMove)] };
}

export const foxAt = (s: FoxGeeseState) => s.cells.indexOf(2);
export const geeseLeft = (s: FoxGeeseState) => s.cells.filter((v) => v === 1).length;

/** Fox jump chains from `from` (each chain ends where no further jump is possible or the fox chooses to stop). */
function jumpChains(s: FoxGeeseState, from: number, cells: number[], path: number[], out: number[][]): void {
  let extended = false;
  for (const d of dirsFrom(s.options, from)) {
    const over = step(from, d);
    const land = step(from, d, 2);
    if (over < 0 || land < 0 || cells[over] !== 1 || cells[land] !== 0) continue;
    // The landing point must be reachable along a drawn line: diagonal jumps need the line to continue.
    if (!dirsFrom(s.options, over).some(([a, b]) => a === d[0] && b === d[1])) continue;
    extended = true;
    const next = cells.slice();
    next[over] = 0;
    next[from] = 0;
    next[land] = 2;
    const p = [...path, land];
    out.push(p);
    jumpChains(s, land, next, p, out);
  }
  void extended;
}

export function foxMoves(s: FoxGeeseState): FoxGeeseMove[] {
  const f = foxAt(s);
  const jumps: number[][] = [];
  jumpChains(s, f, s.cells, [f], jumps);
  const steps = dirsFrom(s.options, f).map((d) => step(f, d)).filter((t) => t >= 0 && s.cells[t] === 0).map((t) => [f, t]);
  if (s.options.forcedJump && jumps.length) return jumps.map((path) => ({ path }));
  return [...jumps, ...steps].map((path) => ({ path }));
}

export function geeseMoves(s: FoxGeeseState): FoxGeeseMove[] {
  const out: FoxGeeseMove[] = [];
  for (const c of POINTS) {
    if (s.cells[c] !== 1) continue;
    // Geese never move backward (up the board).
    for (const d of dirsFrom(s.options, c)) {
      if (d[0] < 0) continue;
      const t = step(c, d);
      if (t >= 0 && s.cells[t] === 0) out.push({ path: [c, t] });
    }
  }
  return out;
}

function rawMoves(s: FoxGeeseState): FoxGeeseMove[] {
  return s.toMove === 0 ? geeseMoves(s) : foxMoves(s);
}

export function captured(s: FoxGeeseState, mv: FoxGeeseMove): number[] {
  if (s.cells[mv.path[0]] !== 2) return [];
  const out: number[] = [];
  for (let i = 1; i < mv.path.length; i++) {
    const a = mv.path[i - 1];
    const b = mv.path[i];
    const ra = Math.floor(a / 7);
    const rb = Math.floor(b / 7);
    if (Math.abs(ra - rb) === 2 || Math.abs((a % 7) - (b % 7)) === 2) out.push((a + b) / 2);
  }
  return out;
}

export function applyMove(s: FoxGeeseState, mv: FoxGeeseMove): FoxGeeseState {
  const cells = s.cells.slice();
  const v = cells[mv.path[0]];
  for (const c of captured(s, mv)) cells[c] = 0;
  cells[mv.path[0]] = 0;
  const to = mv.path[mv.path.length - 1];
  cells[to] = v;
  const toMove = (1 - s.toMove) as PlayerId;
  // A capture or a goose stepping forward can never be undone, so earlier positions cannot come back.
  const irreversible = captured(s, mv).length > 0 || (v === 1 && Math.floor(to / 7) !== Math.floor(mv.path[0] / 7));
  const key = positionKey(cells, toMove);
  return { ...s, cells, toMove, ply: s.ply + 1, keys: irreversible ? [key] : [...s.keys, key] };
}

/** The fox is above every goose. Geese never move up, so they can never trap it. */
export function foxBehind(s: FoxGeeseState): boolean {
  const fr = Math.floor(foxAt(s) / 7);
  for (const c of POINTS) if (s.cells[c] === 1 && Math.floor(c / 7) <= fr) return false;
  return true;
}

export function gameResult(s: FoxGeeseState): GameResult | null {
  const left = geeseLeft(s);
  if (left < GEESE_NEEDED) return { winner: 1, ruleId: "win", reason: `the fox captured ${s.startGeese - left} geese, too many for the rest to trap it` };
  if (foxBehind(s)) return { winner: 1, ruleId: "win", reason: "the fox slipped behind every goose, so they can never trap it" };
  if (rawMoves(s).length === 0) {
    if (s.toMove === 1) return { winner: 0, ruleId: "win", reason: "the geese trapped the fox" };
    return { winner: 1, ruleId: "win", reason: "the geese have no move left" };
  }
  if (repeated(s)) return { winner: null, ruleId: "repeat", reason: "the same position came up three times" };
  if (s.ply >= MAX_PLIES) return { winner: null, ruleId: "limit", reason: "the game hit the length limit" };
  return null;
}

/** The current position has come up three times (same pieces, same side to move). */
export function repeated(s: Pick<FoxGeeseState, "keys">): boolean {
  const last = s.keys[s.keys.length - 1];
  let n = 0;
  for (const k of s.keys) if (k === last) n++;
  return n >= 3;
}

export function legalMoves(s: FoxGeeseState): FoxGeeseMove[] {
  return gameResult(s) ? [] : rawMoves(s);
}

export function moveNotation(s: FoxGeeseState, mv: FoxGeeseMove): string {
  const jump = captured(s, mv).length > 0;
  return mv.path.map(cellName).join(jump ? "x" : "-");
}

export function moveRuleIds(s: FoxGeeseState, mv: FoxGeeseMove): string[] {
  const ids = s.toMove === 0 ? ["geese"] : ["fox"];
  if (s.ply === 0) ids.unshift("setup");
  if (captured(s, mv).length) ids.push("jump");
  return ids;
}

/** Fox's legal steps and jumps from its point (its room to breathe). */
export function foxMobility(s: FoxGeeseState): number {
  return foxMoves({ ...s, toMove: 1 }).length;
}

/** Geese the fox could jump next turn if it were to move now. */
export function hangingGeese(s: FoxGeeseState): number[] {
  const set = new Set<number>();
  for (const m of foxMoves({ ...s, toMove: 1, options: { ...s.options, forcedJump: false } })) for (const c of captured({ ...s, toMove: 1 }, m)) set.add(c);
  return [...set];
}

// Weights are guesses tuned by bot-vs-bot play.
const W = { mob: 1.5, row: 3, exp: 1, pass: 3 };
/** Win chance for `player`. Weights are guesses tuned by bot-vs-bot play. */
export function heuristic(s: FoxGeeseState, player: PlayerId): number {
  const r = gameResult(s);
  if (r) return r.winner === null ? 0.5 : r.winner === player ? 1 : 0;
  const left = geeseLeft(s);
  const mob = foxMobility(s);
  const hangN = hangingGeese(s).length;
  const hang = s.toMove === 1 ? hangN : W.exp * hangN;
  // Geese want to be many, low on the board and packed; fox wants room and targets.
  let depth = 0;
  for (const c of POINTS) if (s.cells[c] === 1) depth += Math.floor(c / 7);
  const fr = Math.floor(foxAt(s) / 7);
  let passed = 0;
  for (const c of POINTS) if (s.cells[c] === 1 && Math.floor(c / 7) > fr) passed++;
  const zFox = W.pass * (passed / Math.max(1, left)) + 1.1 * (s.startGeese - left) + W.mob * mob + 0.8 * hang - W.row * (depth / Math.max(1, left)) - 1.1 * (s.startGeese - 13) + 0.5;
  const p = 1 / (1 + Math.exp(-zFox));
  return player === 1 ? p : 1 - p;
}

export const foxGeeseEngine: GameEngine<FoxGeeseState, FoxGeeseMove> = {
  gameId: "foxgeese",
  currentPlayer: (s) => s.toMove,
  legalMoves,
  apply: applyMove,
  result: gameResult,
  moveKey: (mv) => mv.path.join("-"),
  ruleIds: moveRuleIds,
  heuristic,
};

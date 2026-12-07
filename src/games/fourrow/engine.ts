import type { GameEngine, GameResult, PlayerId } from "../../core/game";
import type { FourRowOptions } from "./options";

/**
 * The grid is stored column by column from the bottom: cell = col * rows + row,
 * row 0 at the bottom. Names: column letter plus row number from 1 at the
 * bottom (a1 is bottom-left). Cells: 0 empty, 1 Dark, 2 Light. Dark goes first.
 */
export interface FourRowState {
  options: FourRowOptions;
  cols: number;
  rows: number;
  grid: Array<0 | 1 | 2>;
  toMove: PlayerId;
  ply: number;
}

/** Drop into `col`, or (pop) pull the mover's disc from the bottom of `col`. */
export interface FourRowMove {
  col: number;
  pop: boolean;
}

export const PLAYER_NAMES = ["Dark", "Light"] as const;
export const mark = (p: PlayerId): 1 | 2 => (p === 0 ? 1 : 2);

export function dims(o: FourRowOptions): { cols: number; rows: number } {
  return o.large ? { cols: 9, rows: 7 } : { cols: 7, rows: 6 };
}

/** With pull-from-the-bottom, games can circle; this many plies is a draw. */
export function maxPlies(s: { cols: number; rows: number; options: FourRowOptions }): number {
  return s.options.pop ? s.cols * s.rows * 2 : s.cols * s.rows;
}

export function cellName(rows: number, cell: number): string {
  return "abcdefghi"[Math.floor(cell / rows)] + String((cell % rows) + 1);
}

export function parseCell(rows: number, name: string): number {
  return "abcdefghi".indexOf(name[0]) * rows + Number(name.slice(1)) - 1;
}

export function initialState(options: FourRowOptions): FourRowState {
  const { cols, rows } = dims(options);
  return { options, cols, rows, grid: new Array(cols * rows).fill(0), toMove: 0, ply: 0 };
}

/** Build a position from columns written bottom-up, e.g. ["dl", "", "d"]. */
export function customState(options: FourRowOptions, columns: string[], toMove: PlayerId): FourRowState {
  const s = initialState(options);
  columns.forEach((col, c) => [...col].forEach((ch, r) => (s.grid[c * s.rows + r] = ch === "d" ? 1 : 2)));
  s.toMove = toMove;
  s.ply = s.grid.filter((x) => x).length;
  return s;
}

export function height(s: FourRowState, col: number): number {
  let h = 0;
  while (h < s.rows && s.grid[col * s.rows + h] !== 0) h++;
  return h;
}

const LINE_DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]] as const;

/** All lines of four cells on this grid. */
const LINES_CACHE = new Map<string, number[][]>();
export function allLines(cols: number, rows: number): number[][] {
  const key = `${cols}x${rows}`;
  if (!LINES_CACHE.has(key)) {
    const out: number[][] = [];
    for (let c = 0; c < cols; c++)
      for (let r = 0; r < rows; r++)
        for (const [dc, dr] of LINE_DIRS) {
          const ec = c + 3 * dc;
          const er = r + 3 * dr;
          if (ec < 0 || ec >= cols || er < 0 || er >= rows) continue;
          out.push([0, 1, 2, 3].map((k) => (c + k * dc) * rows + r + k * dr));
        }
    LINES_CACHE.set(key, out);
  }
  return LINES_CACHE.get(key)!;
}

/** Lines of four completed by mark `m`. */
export function fours(s: Pick<FourRowState, "cols" | "rows" | "grid">, m: number): number[][] {
  return allLines(s.cols, s.rows).filter((ln) => ln.every((x) => s.grid[x] === m));
}

export function applyMove(s: FourRowState, mv: FourRowMove): FourRowState {
  const grid = s.grid.slice();
  const base = mv.col * s.rows;
  if (mv.pop) {
    for (let r = 0; r < s.rows - 1; r++) grid[base + r] = grid[base + r + 1];
    grid[base + s.rows - 1] = 0;
  } else {
    grid[base + height(s, mv.col)] = mark(s.toMove);
  }
  return { ...s, grid, toMove: (1 - s.toMove) as PlayerId, ply: s.ply + 1 };
}

/** The player who just moved is 1 - toMove. */
export function gameResult(s: FourRowState): GameResult | null {
  const last = (1 - s.toMove) as PlayerId;
  const lastLines = fours(s, mark(last));
  const nextLines = fours(s, mark(s.toMove));
  if (lastLines.length) return { winner: last, ruleId: "win", reason: `${PLAYER_NAMES[last]} lined up four` };
  // A pull can complete the opponent's line instead.
  if (nextLines.length) return { winner: s.toMove, ruleId: "win", reason: `${PLAYER_NAMES[last]}'s pull completed ${PLAYER_NAMES[s.toMove]}'s line of four` };
  if (s.grid.every((x) => x !== 0) && !s.options.pop) return { winner: null, ruleId: "draw", reason: "the grid is full with no line of four" };
  if (s.ply >= maxPlies(s)) return { winner: null, ruleId: "draw", reason: "the game hit the length limit" };
  return null;
}

export function legalMoves(s: FourRowState): FourRowMove[] {
  if (gameResult(s)) return [];
  const out: FourRowMove[] = [];
  for (let c = 0; c < s.cols; c++) if (height(s, c) < s.rows) out.push({ col: c, pop: false });
  if (s.options.pop) for (let c = 0; c < s.cols; c++) if (s.grid[c * s.rows] === mark(s.toMove)) out.push({ col: c, pop: true });
  return out;
}

export function moveNotation(s: { rows: number }, mv: FourRowMove, before?: FourRowState): string {
  if (mv.pop) return `pull ${"abcdefghi"[mv.col]}1`;
  const h = before ? height(before, mv.col) : 0;
  return before ? cellName(s.rows, mv.col * s.rows + h) : "abcdefghi"[mv.col];
}

export function moveRuleIds(s: FourRowState, mv: FourRowMove): string[] {
  const ids = [mv.pop ? "pop" : "drop"];
  if (s.ply === 0) ids.unshift("setup");
  return ids;
}

/** Empty cells where mark `m` would complete a line of four. */
export function winningCells(s: FourRowState, m: number): number[] {
  const out = new Set<number>();
  for (const ln of allLines(s.cols, s.rows)) {
    const empty = ln.filter((x) => s.grid[x] === 0);
    if (empty.length === 1 && ln.filter((x) => s.grid[x] === m).length === 3) out.add(empty[0]);
  }
  return [...out].sort((a, b) => a - b);
}

/** Winning cells that can be filled right now (the cell below is filled). */
export function playableWins(s: FourRowState, m: number): number[] {
  return winningCells(s, m).filter((x) => x % s.rows === height(s, Math.floor(x / s.rows)));
}

/** Rough chance that `player` wins, 0..1. Counts open lines; weights are first guesses. */
export function heuristic(s: FourRowState, player: PlayerId): number {
  const me = mark(player);
  const them = mark((1 - player) as PlayerId);
  let z = 0;
  for (const ln of allLines(s.cols, s.rows)) {
    let a = 0;
    let b = 0;
    for (const x of ln) {
      if (s.grid[x] === me) a++;
      else if (s.grid[x] === them) b++;
    }
    if (a && !b) z += a === 3 ? 0.35 : a === 2 ? 0.08 : 0.01;
    if (b && !a) z -= b === 3 ? 0.35 : b === 2 ? 0.08 : 0.01;
  }
  // Centre columns take part in more lines.
  const mid = (s.cols - 1) / 2;
  for (let c = 0; c < s.cols; c++)
    for (let r = 0; r < s.rows; r++) {
      const v = s.grid[c * s.rows + r];
      if (v) z += (v === me ? 1 : -1) * 0.03 * (mid - Math.abs(c - mid));
    }
  return 1 / (1 + Math.exp(-z));
}

/** Playout policy: win if you can, block an immediate loss, else play at random. */
export function playoutMove(s: FourRowState, rng: () => number): FourRowMove {
  const moves = legalMoves(s);
  const drops = moves.filter((m) => !m.pop);
  const me = mark(s.toMove);
  const them = 3 - me;
  const landing = (m: FourRowMove) => m.col * s.rows + height(s, m.col);
  const win = playableWins(s, me);
  const winMove = drops.find((m) => win.includes(landing(m)));
  if (winMove) return winMove;
  const threat = playableWins(s, them);
  const block = drops.find((m) => threat.includes(landing(m)));
  if (block) return block;
  return moves[Math.floor(rng() * moves.length)];
}

export const fourRowEngine: GameEngine<FourRowState, FourRowMove> = {
  gameId: "fourrow",
  currentPlayer: (s) => s.toMove,
  legalMoves,
  apply: applyMove,
  result: gameResult,
  moveKey: (mv) => `${mv.pop ? "p" : "d"}${mv.col}`,
  ruleIds: moveRuleIds,
  heuristic,
  playoutMove,
};

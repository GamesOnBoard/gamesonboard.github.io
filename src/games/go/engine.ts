import type { GameEngine, GameResult, PlayerId } from "../../core/game";
import type { GoOptions } from "./options";

/**
 * Points are numbered row by row from the top-left (index = row * n + col).
 * Names: column letter plus row number from 1 at the bottom (a1 bottom-left).
 * Cells: 0 empty, 1 Black (black), 2 White (white). Black plays first.
 * Games are played out: every stone left on the board at the end counts as alive.
 */
export interface GoState {
  options: GoOptions;
  n: number;
  board: number[];
  toMove: PlayerId;
  ply: number;
  /** Point where an immediate recapture is forbidden (ko), or -1. */
  ko: number;
  /** Consecutive passes. Two end the game. */
  passes: number;
  /** Stones each player has captured. */
  prisoners: [number, number];
}

/** A stone on `pt`, or a pass (pt = -1). */
export interface GoMove {
  pt: number;
}

export const PLAYER_NAMES = ["Black", "White"] as const;
/** Column letters skip "i", as on every Go board (it looks too much like "j"). */
export const LETTERS = "abcdefghj";

export const sizeOf = (o: GoOptions) => (o.small ? 7 : 9);
/** Komi: 7.5 under area scoring (as in Chinese rules, so no draws), 6.5 under territory scoring. */
export const komi = (o: GoOptions) => (o.territory ? 6.5 : 7.5);
export const maxPlies = (n: number) => n * n * 3;
export const mark = (p: PlayerId) => (p === 0 ? 1 : 2);

export function pointName(n: number, pt: number): string {
  return LETTERS[pt % n] + String(n - Math.floor(pt / n));
}

export function parsePoint(n: number, name: string): number {
  return (n - Number(name.slice(1))) * n + LETTERS.indexOf(name[0]);
}

const NB = new Map<number, number[][]>();
export function neighbours(n: number): number[][] {
  if (!NB.has(n)) {
    const out: number[][] = [];
    for (let i = 0; i < n * n; i++) {
      const r = Math.floor(i / n);
      const c = i % n;
      const a: number[] = [];
      if (r > 0) a.push(i - n);
      if (r < n - 1) a.push(i + n);
      if (c > 0) a.push(i - 1);
      if (c < n - 1) a.push(i + 1);
      out.push(a);
    }
    NB.set(n, out);
  }
  return NB.get(n)!;
}

export function initialState(options: GoOptions): GoState {
  const n = sizeOf(options);
  return { options, n, board: new Array(n * n).fill(0), toMove: 0, ply: 0, ko: -1, passes: 0, prisoners: [0, 0] };
}

export function customState(options: GoOptions, stones: Record<string, "d" | "l">, toMove: PlayerId): GoState {
  const s = initialState(options);
  for (const [k, v] of Object.entries(stones)) s.board[parsePoint(s.n, k)] = v === "d" ? 1 : 2;
  s.toMove = toMove;
  s.ply = 10;
  return s;
}

/** The group containing pt and its liberties. */
export function group(board: ArrayLike<number>, n: number, pt: number): { stones: number[]; libs: number[] } {
  const colour = board[pt];
  const nb = neighbours(n);
  const seen = new Set<number>([pt]);
  const libs = new Set<number>();
  const stack = [pt];
  const stones: number[] = [];
  while (stack.length) {
    const x = stack.pop()!;
    stones.push(x);
    for (const y of nb[x]) {
      if (board[y] === 0) libs.add(y);
      else if (board[y] === colour && !seen.has(y)) {
        seen.add(y);
        stack.push(y);
      }
    }
  }
  return { stones, libs: [...libs] };
}

export interface PlayInfo {
  board: number[];
  captured: number[];
  /** Liberties of the played stone's group afterwards. */
  libs: number;
  ko: number;
}

/** Plays a stone; null when illegal (occupied, ko, or suicide). */
export function play(s: GoState, pt: number): PlayInfo | null {
  if (s.board[pt] !== 0 || pt === s.ko) return null;
  const n = s.n;
  const me = mark(s.toMove);
  const them = 3 - me;
  const board = s.board.slice();
  board[pt] = me;
  const captured: number[] = [];
  for (const y of neighbours(n)[pt]) {
    if (board[y] !== them) continue;
    const g = group(board, n, y);
    if (g.libs.length === 0) for (const x of g.stones) {
      board[x] = 0;
      captured.push(x);
    }
  }
  const mine = group(board, n, pt);
  if (mine.libs.length === 0) return null; // suicide
  const ko = captured.length === 1 && mine.stones.length === 1 && mine.libs.length === 1 ? captured[0] : -1;
  return { board, captured, libs: mine.libs.length, ko };
}

/** An empty point whose neighbours are all `m` stones, each in a group with 2+ liberties: filling it is pointless. */
export function isOwnEye(s: GoState, pt: number, m: number): boolean {
  const nb = neighbours(s.n)[pt];
  if (s.board[pt] !== 0 || !nb.every((y) => s.board[y] === m)) return false;
  return nb.every((y) => group(s.board, s.n, y).libs.length > 1);
}

/** Area score: stones plus empty regions touching only one colour. Territory: those regions only. */
export function regions(s: Pick<GoState, "board" | "n">): { owner: number[]; area: [number, number]; terr: [number, number] } {
  const n = s.n;
  const owner = new Array(n * n).fill(0);
  const area: [number, number] = [0, 0];
  const terr: [number, number] = [0, 0];
  const seen = new Uint8Array(n * n);
  for (let i = 0; i < n * n; i++) {
    if (s.board[i]) {
      area[s.board[i] - 1]++;
      owner[i] = s.board[i];
      continue;
    }
    if (seen[i]) continue;
    const region: number[] = [];
    const touch = new Set<number>();
    const stack = [i];
    seen[i] = 1;
    while (stack.length) {
      const x = stack.pop()!;
      region.push(x);
      for (const y of neighbours(n)[x]) {
        if (s.board[y]) touch.add(s.board[y]);
        else if (!seen[y]) {
          seen[y] = 1;
          stack.push(y);
        }
      }
    }
    if (touch.size === 1) {
      const c = [...touch][0];
      for (const x of region) owner[x] = c;
      area[c - 1] += region.length;
      terr[c - 1] += region.length;
    }
  }
  return { owner, area, terr };
}

export function scores(s: GoState): [number, number] {
  const r = regions(s);
  const k = komi(s.options);
  if (s.options.territory) return [r.terr[0] + s.prisoners[0], r.terr[1] + s.prisoners[1] + k];
  return [r.area[0], r.area[1] + k];
}

export function gameResult(s: GoState): GameResult | null {
  const done = s.passes >= 2 ? "both players passed" : s.ply >= maxPlies(s.n) ? "the game hit our length limit" : null;
  if (!done) return null;
  const [d, l] = scores(s);
  const ruleId = s.passes >= 2 ? "score" : "limit";
  if (d === l) return { winner: null, ruleId, reason: `${done}: Black ${d}, White ${l} with komi, so the game is drawn` };
  const w: PlayerId = d > l ? 0 : 1;
  return { winner: w, ruleId, reason: `${done}: Black ${d}, White ${l} with komi, so ${PLAYER_NAMES[w]} wins by ${Math.abs(d - l)}` };
}

export function legalMoves(s: GoState): GoMove[] {
  if (gameResult(s)) return [];
  const out: GoMove[] = [];
  for (let i = 0; i < s.board.length; i++) if (s.board[i] === 0 && play(s, i)) out.push({ pt: i });
  out.push({ pt: -1 });
  return out;
}

export function applyMove(s: GoState, mv: GoMove): GoState {
  const next = (1 - s.toMove) as PlayerId;
  if (mv.pt < 0) return { ...s, toMove: next, ply: s.ply + 1, ko: -1, passes: s.passes + 1 };
  const info = play(s, mv.pt);
  if (!info) throw new Error(`Illegal move ${pointName(s.n, mv.pt)}`);
  const prisoners: [number, number] = [s.prisoners[0], s.prisoners[1]];
  prisoners[s.toMove] += info.captured.length;
  return { options: s.options, n: s.n, board: info.board, toMove: next, ply: s.ply + 1, ko: info.ko, passes: 0, prisoners };
}

export function moveNotation(s: { n: number }, mv: GoMove): string {
  return mv.pt < 0 ? "pass" : pointName(s.n, mv.pt);
}

export function moveRuleIds(s: GoState, mv: GoMove): string[] {
  if (mv.pt < 0) return s.passes >= 1 ? ["pass", "score"] : ["pass"];
  const ids = ["place"];
  if (s.ply === 0) ids.unshift("setup");
  const info = play(s, mv.pt)!;
  if (info.captured.length) ids.push("capture");
  if (info.ko >= 0) ids.push("ko");
  return ids;
}

/** Moves worth searching: no filling your own eyes; pass only near the end. */
export function searchMoves(s: GoState): GoMove[] {
  const me = mark(s.toMove);
  const out: GoMove[] = [];
  for (let i = 0; i < s.board.length; i++) if (s.board[i] === 0 && !isOwnEye(s, i, me) && play(s, i)) out.push({ pt: i });
  if (out.length === 0 || s.passes > 0 || s.ply >= s.n * s.n * 0.6) out.push({ pt: -1 });
  return out;
}

export function playoutMove(s: GoState, rng: () => number): GoMove {
  const me = mark(s.toMove);
  const empties: number[] = [];
  for (let i = 0; i < s.board.length; i++) if (s.board[i] === 0) empties.push(i);
  // Try random points; skip own eyes and illegal points.
  for (let t = empties.length; t > 0; t--) {
    const j = Math.floor(rng() * t);
    const pt = empties[j];
    empties[j] = empties[t - 1];
    if (!isOwnEye(s, pt, me) && play(s, pt)) return { pt };
  }
  return { pt: -1 };
}

/** Rough chance that `player` wins, 0..1, from the current area count. */
export function heuristic(s: GoState, player: PlayerId): number {
  const [d, l] = scores(s);
  const diff = player === 0 ? d - l : l - d;
  return 1 / (1 + Math.exp(-diff / (s.n * 0.9)));
}

export const goEngine: GameEngine<GoState, GoMove> = {
  gameId: "go",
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

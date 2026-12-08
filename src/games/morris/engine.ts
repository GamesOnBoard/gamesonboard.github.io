import type { GameEngine, GameResult, PlayerId } from "../../core/game";
import type { MorrisOptions } from "./options";

/**
 * The board is three nested squares joined at their midpoints: 24 points,
 * named like a 7x7 grid (a1 bottom-left, g7 top-right). Cells: 0 empty,
 * 1 Dark, 2 Light. Dark places first.
 */
export interface MorrisState {
  options: MorrisOptions;
  board: Array<0 | 1 | 2>;
  /** Pieces each player has still to place. */
  inHand: [number, number];
  toMove: PlayerId;
  ply: number;
  /** Turns in a row with no piece removed, counted after all pieces are placed. */
  quietPlies: number;
}

/** Place (from = -1), slide or fly, and the piece removed if the move closes a mill (-1 if none). */
export interface MorrisMove {
  from: number;
  to: number;
  remove: number;
}

export const PLAYER_NAMES = ["Dark", "Light"] as const;
export const MAX_PLIES = 300;

export const POINT_NAMES = [
  "a7", "d7", "g7",
  "b6", "d6", "f6",
  "c5", "d5", "e5",
  "a4", "b4", "c4", "e4", "f4", "g4",
  "c3", "d3", "e3",
  "b2", "d2", "f2",
  "a1", "d1", "g1",
] as const;

const IDX = new Map<string, number>(POINT_NAMES.map((n, i) => [n, i]));
const L = (...names: string[]) => names.map((n) => IDX.get(n)!);

const SQUARE_LINES = [
  L("a7", "d7", "g7"), L("b6", "d6", "f6"), L("c5", "d5", "e5"), L("a4", "b4", "c4"),
  L("e4", "f4", "g4"), L("c3", "d3", "e3"), L("b2", "d2", "f2"), L("a1", "d1", "g1"),
  L("a7", "a4", "a1"), L("b6", "b4", "b2"), L("c5", "c4", "c3"), L("d7", "d6", "d5"),
  L("d3", "d2", "d1"), L("e5", "e4", "e3"), L("f6", "f4", "f2"), L("g7", "g4", "g1"),
];
const DIAGONALS = [L("a7", "b6", "c5"), L("g7", "f6", "e5"), L("a1", "b2", "c3"), L("g1", "f2", "e3")];

export function lines(o: MorrisOptions): number[][] {
  return o.twelve ? [...SQUARE_LINES, ...DIAGONALS] : SQUARE_LINES;
}

const ADJ_CACHE = new Map<boolean, number[][]>();
export function neighbours(o: MorrisOptions): number[][] {
  if (!ADJ_CACHE.has(o.twelve)) {
    const adj: number[][] = POINT_NAMES.map(() => []);
    for (const [a, b, c] of lines(o)) {
      adj[a].push(b);
      adj[b].push(a, c);
      adj[c].push(b);
    }
    ADJ_CACHE.set(o.twelve, adj);
  }
  return ADJ_CACHE.get(o.twelve)!;
}

export function pointName(i: number): string {
  return POINT_NAMES[i];
}

export function parsePoint(name: string): number {
  const i = IDX.get(name);
  if (i === undefined) throw new Error(`Bad point ${name}`);
  return i;
}

/** Grid position (column 0..6 from the left, row 0..6 from the top) for drawing. */
export function pointXY(i: number): [number, number] {
  const n = POINT_NAMES[i];
  return ["abcdefg".indexOf(n[0]), 7 - Number(n[1])];
}

export function piecesPerSide(o: MorrisOptions): number {
  return o.twelve ? 12 : 9;
}

export function initialState(options: MorrisOptions): MorrisState {
  const n = piecesPerSide(options);
  return { options, board: new Array(24).fill(0), inHand: [n, n], toMove: 0, ply: 0, quietPlies: 0 };
}

export function customState(
  options: MorrisOptions,
  pieces: Record<string, "d" | "l">,
  toMove: PlayerId,
  inHand: [number, number] = [0, 0],
): MorrisState {
  const board: Array<0 | 1 | 2> = new Array(24).fill(0);
  for (const [name, p] of Object.entries(pieces)) board[parsePoint(name)] = p === "d" ? 1 : 2;
  return { options, board, inHand, toMove, ply: 0, quietPlies: 0 };
}

const mark = (p: PlayerId): 1 | 2 => (p === 0 ? 1 : 2);

export function onBoard(s: MorrisState, p: PlayerId): number {
  const m = mark(p);
  let n = 0;
  for (const c of s.board) if (c === m) n++;
  return n;
}

export function totalPieces(s: MorrisState, p: PlayerId): number {
  return onBoard(s, p) + s.inHand[p];
}

/** Lines through point i that are full of `m` pieces on this board. */
export function millsAt(board: ArrayLike<number>, o: MorrisOptions, i: number, m: number): number[][] {
  return lines(o).filter((ln) => ln.includes(i) && ln.every((x) => board[x] === m));
}

export function inMill(board: ArrayLike<number>, o: MorrisOptions, i: number): boolean {
  return board[i] !== 0 && millsAt(board, o, i, board[i]).length > 0;
}

export type Phase = "place" | "move" | "fly";

export function phaseOf(s: MorrisState, p: PlayerId): Phase {
  if (s.inHand[p] > 0) return "place";
  if (s.options.flying && onBoard(s, p) === 3) return "fly";
  return "move";
}

/** Opponent pieces that may be removed after closing a mill. */
export function removable(board: ArrayLike<number>, o: MorrisOptions, foe: PlayerId): number[] {
  const m = mark(foe);
  const theirs: number[] = [];
  for (let i = 0; i < 24; i++) if (board[i] === m) theirs.push(i);
  if (!o.millsProtected) return theirs;
  const free = theirs.filter((i) => !inMill(board, o, i));
  return free.length > 0 ? free : theirs;
}

export interface LegalInfo {
  moves: MorrisMove[];
  phase: Phase;
  /** Closing a mill had to spare pieces in mills. */
  protectedSpared: boolean;
}

export function legalMovesInfo(s: MorrisState): LegalInfo {
  const p = s.toMove;
  const m = mark(p);
  const phase = phaseOf(s, p);
  const base: Array<[number, number]> = [];
  if (phase === "place") {
    for (let i = 0; i < 24; i++) if (s.board[i] === 0) base.push([-1, i]);
  } else {
    const adj = neighbours(s.options);
    for (let i = 0; i < 24; i++) {
      if (s.board[i] !== m) continue;
      if (phase === "fly") {
        for (let j = 0; j < 24; j++) if (s.board[j] === 0) base.push([i, j]);
      } else {
        for (const j of adj[i]) if (s.board[j] === 0) base.push([i, j]);
      }
    }
  }
  const moves: MorrisMove[] = [];
  let protectedSpared = false;
  const board = s.board.slice();
  for (const [from, to] of base) {
    if (from >= 0) board[from] = 0;
    board[to] = m;
    if (millsAt(board, s.options, to, m).length > 0) {
      const targets = removable(board, s.options, (1 - p) as PlayerId);
      const foeCount = board.filter((c) => c === mark((1 - p) as PlayerId)).length;
      if (s.options.millsProtected && targets.length < foeCount) protectedSpared = true;
      if (targets.length === 0) moves.push({ from, to, remove: -1 });
      for (const r of targets) moves.push({ from, to, remove: r });
    } else moves.push({ from, to, remove: -1 });
    board[to] = 0;
    if (from >= 0) board[from] = m;
  }
  return { moves, phase, protectedSpared };
}

export function applyMove(s: MorrisState, mv: MorrisMove): MorrisState {
  const board = s.board.slice();
  const p = s.toMove;
  const inHand: [number, number] = [s.inHand[0], s.inHand[1]];
  if (mv.from >= 0) board[mv.from] = 0;
  else inHand[p]--;
  board[mv.to] = mark(p);
  if (mv.remove >= 0) board[mv.remove] = 0;
  const placing = s.inHand[0] > 0 || s.inHand[1] > 0;
  return {
    options: s.options,
    board,
    inHand,
    toMove: (1 - p) as PlayerId,
    ply: s.ply + 1,
    quietPlies: placing || mv.remove >= 0 ? 0 : s.quietPlies + 1,
  };
}

export function gameResult(s: MorrisState): GameResult | null {
  const p = s.toMove;
  const name = PLAYER_NAMES[p];
  for (const q of [0, 1] as const) {
    if (totalPieces(s, q) < 3) {
      return { winner: (1 - q) as PlayerId, ruleId: "win", reason: `${PLAYER_NAMES[q]} has only 2 pieces left` };
    }
  }
  if (s.options.twelve && s.inHand[0] === 0 && s.inHand[1] === 0 && s.board.every((c) => c !== 0)) {
    return { winner: null, ruleId: "draw", reason: "the board filled up with no point left to move to" };
  }
  if (legalMovesInfo(s).moves.length === 0) {
    return { winner: (1 - p) as PlayerId, ruleId: "win", reason: `${name} is blocked and cannot move` };
  }
  if (s.quietPlies >= s.options.drawAfterQuietPlies) {
    return { winner: null, ruleId: "draw", reason: `${s.options.drawAfterQuietPlies} moves in a row passed with no piece removed` };
  }
  if (s.ply >= MAX_PLIES) return { winner: null, ruleId: "limit", reason: "the game hit our length limit" };
  return null;
}

export function moveNotation(mv: MorrisMove): string {
  const base = mv.from < 0 ? pointName(mv.to) : `${pointName(mv.from)}-${pointName(mv.to)}`;
  return mv.remove >= 0 ? `${base}x${pointName(mv.remove)}` : base;
}

export function moveRuleIds(s: MorrisState, mv: MorrisMove, info: LegalInfo): string[] {
  const ids: string[] = [];
  if (info.phase === "place") ids.push("place");
  else if (info.phase === "fly" && !neighbours(s.options)[mv.from].includes(mv.to)) ids.push("fly");
  else ids.push("move");
  if (mv.remove >= 0) {
    ids.push("mill", "remove");
  }
  if (s.ply === 0) ids.unshift("setup");
  return ids;
}

/** Lines where `p` has two pieces and the third point is empty: a mill one move away. */
export function openTwos(s: MorrisState, p: PlayerId): number[][] {
  const m = mark(p);
  return lines(s.options).filter((ln) => ln.filter((x) => s.board[x] === m).length === 2 && ln.some((x) => s.board[x] === 0));
}

/**
 * Empty points where player p could complete a mill on their next turn,
 * given how they move now (placing, sliding or flying).
 */
export function millThreats(s: MorrisState, p: PlayerId): number[] {
  const m = mark(p);
  const phase = phaseOf(s, p);
  const adj = neighbours(s.options);
  const out = new Set<number>();
  for (const ln of openTwos(s, p)) {
    const gap = ln.find((x) => s.board[x] === 0)!;
    if (phase !== "move") out.add(gap);
    // Sliding: some other piece of ours must be next to the gap.
    else if (adj[gap].some((j) => s.board[j] === m && !ln.includes(j))) out.add(gap);
  }
  return [...out].sort((a, b) => a - b);
}

function mobility(s: MorrisState, p: PlayerId): number {
  const m = mark(p);
  const adj = neighbours(s.options);
  let n = 0;
  for (let i = 0; i < 24; i++) if (s.board[i] === m) for (const j of adj[i]) if (s.board[j] === 0) n++;
  return n;
}

/** Rough chance that `player` wins, 0..1. Weights are first guesses, to tune. */
export function heuristic(s: MorrisState, player: PlayerId): number {
  const foe = (1 - player) as PlayerId;
  const z =
    0.9 * (totalPieces(s, player) - totalPieces(s, foe)) +
    0.25 * (millThreats(s, player).length - millThreats(s, foe).length) +
    0.04 * (mobility(s, player) - mobility(s, foe));
  return 1 / (1 + Math.exp(-z));
}

export const morrisEngine: GameEngine<MorrisState, MorrisMove> = {
  gameId: "morris",
  currentPlayer: (s) => s.toMove,
  legalMoves: (s) => (gameResult(s) ? [] : legalMovesInfo(s).moves),
  apply: applyMove,
  result: gameResult,
  moveKey: moveNotation,
  ruleIds: (s, m) => moveRuleIds(s, m, legalMovesInfo(s)),
  heuristic,
};

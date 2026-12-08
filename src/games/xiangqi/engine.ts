import type { GameEngine, GameResult, PlayerId } from "../../core/game";
import type { XiangqiOptions } from "./options";

/**
 * Xiangqi on 9 files by 10 ranks. cell = row * 9 + col, row 0 at the top
 * (Black's back rank). Names: file letter a..i plus rank 1..10 counted from
 * Red's side (a1 is Red's bottom-left). Pieces: positive Red, negative Black:
 * 1 general, 2 advisor, 3 elephant, 4 horse, 5 chariot, 6 cannon, 7 soldier.
 * Red (seat 0) moves first.
 */
export interface XiangqiState {
  options: XiangqiOptions;
  board: number[];
  toMove: PlayerId;
  ply: number;
  /** Plies since the last capture (for the draw limit). */
  quiet: number;
}

export interface XiangqiMove {
  from: number;
  to: number;
}

export const PLAYER_NAMES = ["Red", "Black"] as const;
export const G = 1, A = 2, E = 3, H = 4, R = 5, C = 6, S = 7;
export const PIECE_NAMES = ["", "general", "advisor", "elephant", "horse", "chariot", "cannon", "soldier"];
export const PIECE_LETTERS = ["", "G", "A", "E", "H", "R", "C", "S"];
export const MAX_PLIES = 300;
export const QUIET_LIMIT = 120;
const FILES = "abcdefghi";

export const rowOf = (c: number) => Math.floor(c / 9);
export const colOf = (c: number) => c % 9;
export const sideOf = (v: number): PlayerId => (v > 0 ? 0 : 1);
export const kindOf = (v: number) => Math.abs(v);
export const cellName = (c: number) => FILES[colOf(c)] + String(10 - rowOf(c));
export const parseCell = (n: string) => (10 - Number(n.slice(1))) * 9 + FILES.indexOf(n[0]);

export function initialState(options: XiangqiOptions): XiangqiState {
  const board = new Array(90).fill(0);
  const back = [R, H, E, A, G, A, E, H, R];
  back.forEach((p, c) => {
    board[c] = -p;
    board[81 + c] = p;
  });
  if (!options.noCannons) {
    board[2 * 9 + 1] = -C;
    board[2 * 9 + 7] = -C;
    board[7 * 9 + 1] = C;
    board[7 * 9 + 7] = C;
  }
  for (const c of [0, 2, 4, 6, 8]) {
    board[3 * 9 + c] = -S;
    board[6 * 9 + c] = S;
  }
  return { options, board, toMove: 0, ply: 0, quiet: 0 };
}

/** Build a position from 10 rows written top-down; Red upper case, Black lower case, letters as PIECE_LETTERS. */
export function customState(options: XiangqiOptions, rows: string[], toMove: PlayerId): XiangqiState {
  const board = new Array(90).fill(0);
  rows.forEach((row, r) =>
    [...row].forEach((ch, c) => {
      const k = PIECE_LETTERS.indexOf(ch.toUpperCase());
      if (k > 0) board[r * 9 + c] = ch === ch.toUpperCase() ? k : -k;
    }),
  );
  return { options, board, toMove, ply: 0, quiet: 0 };
}

const inBoard = (r: number, c: number) => r >= 0 && r < 10 && c >= 0 && c < 9;
const inPalace = (side: PlayerId, r: number, c: number) => c >= 3 && c <= 5 && (side === 0 ? r >= 7 : r <= 2);
const ownHalf = (side: PlayerId, r: number) => (side === 0 ? r >= 5 : r <= 4);
const ORTHO = [[-1, 0], [1, 0], [0, -1], [0, 1]] as const;
const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]] as const;

/** Destinations of the piece on `from`, ignoring checks. */
export function pseudoTargets(b: number[], from: number): number[] {
  const v = b[from];
  const side = sideOf(v);
  const r = rowOf(from);
  const c = colOf(from);
  const out: number[] = [];
  const add = (rr: number, cc: number) => {
    if (!inBoard(rr, cc)) return;
    const t = b[rr * 9 + cc];
    if (t === 0 || sideOf(t) !== side) out.push(rr * 9 + cc);
  };
  switch (kindOf(v)) {
    case G:
      for (const [dr, dc] of ORTHO) if (inPalace(side, r + dr, c + dc)) add(r + dr, c + dc);
      break;
    case A:
      for (const [dr, dc] of DIAG) if (inPalace(side, r + dr, c + dc)) add(r + dr, c + dc);
      break;
    case E:
      for (const [dr, dc] of DIAG) {
        const rr = r + 2 * dr;
        const cc = c + 2 * dc;
        if (!inBoard(rr, cc) || !ownHalf(side, rr) || b[(r + dr) * 9 + c + dc] !== 0) continue;
        add(rr, cc);
      }
      break;
    case H:
      for (const [dr, dc] of ORTHO) {
        if (!inBoard(r + dr, c + dc) || b[(r + dr) * 9 + c + dc] !== 0) continue;
        if (dr === 0) {
          add(r - 1, c + 2 * dc);
          add(r + 1, c + 2 * dc);
        } else {
          add(r + 2 * dr, c - 1);
          add(r + 2 * dr, c + 1);
        }
      }
      break;
    case R:
      for (const [dr, dc] of ORTHO) {
        let rr = r + dr;
        let cc = c + dc;
        while (inBoard(rr, cc)) {
          const t = b[rr * 9 + cc];
          if (t === 0) out.push(rr * 9 + cc);
          else {
            if (sideOf(t) !== side) out.push(rr * 9 + cc);
            break;
          }
          rr += dr;
          cc += dc;
        }
      }
      break;
    case C:
      for (const [dr, dc] of ORTHO) {
        let rr = r + dr;
        let cc = c + dc;
        let screen = false;
        while (inBoard(rr, cc)) {
          const t = b[rr * 9 + cc];
          if (!screen) {
            if (t === 0) out.push(rr * 9 + cc);
            else screen = true;
          } else if (t !== 0) {
            if (sideOf(t) !== side) out.push(rr * 9 + cc);
            break;
          }
          rr += dr;
          cc += dc;
        }
      }
      break;
    case S: {
      const fwd = side === 0 ? -1 : 1;
      add(r + fwd, c);
      if (!ownHalf(side, r)) {
        add(r, c - 1);
        add(r, c + 1);
      }
      break;
    }
  }
  return out;
}

export function generalAt(b: number[], side: PlayerId): number {
  return b.indexOf(side === 0 ? G : -G);
}

/** Is the cell attacked by `by`? (Includes the generals facing each other.) */
export function attacked(b: number[], cell: number, by: PlayerId): boolean {
  const r = rowOf(cell);
  const c = colOf(cell);
  const mine = (v: number, k: number) => v !== 0 && sideOf(v) === by && kindOf(v) === k;
  // Chariots, cannons and the facing general along lines.
  for (const [dr, dc] of ORTHO) {
    let rr = r + dr;
    let cc = c + dc;
    let screens = 0;
    while (inBoard(rr, cc)) {
      const t = b[rr * 9 + cc];
      if (t !== 0) {
        if (screens === 0) {
          if (mine(t, R)) return true;
          if (dc === 0 && mine(t, G)) return true; // flying general (only along a file)
          if (mine(t, S) && Math.abs(rr - r) + Math.abs(cc - c) === 1) {
            const fwd = by === 0 ? -1 : 1;
            if (rr + fwd === r && cc === c) return true;
            if (rr === r && !ownHalf(by, rr)) return true;
          }
        } else if (screens === 1) {
          if (mine(t, C)) return true;
          break;
        }
        screens++;
      }
      rr += dr;
      cc += dc;
    }
  }
  // Horses: a horse at (r+2dr, c+dc) attacks via leg at (r+dr, c+dc) [the leg is next to the horse].
  for (const [dr, dc] of DIAG) {
    for (const [hr, hc, lr, lc] of [
      [r + 2 * dr, c + dc, r + dr, c + dc],
      [r + dr, c + 2 * dc, r + dr, c + dc],
    ]) {
      if (!inBoard(hr, hc)) continue;
      if (mine(b[hr * 9 + hc], H) && b[lr * 9 + lc] === 0) return true;
    }
  }
  // Adjacent general (inside the palace).
  for (const [dr, dc] of ORTHO) if (inBoard(r + dr, c + dc) && mine(b[(r + dr) * 9 + c + dc], G)) return true;
  // Advisors and elephants only matter near their own side; check them for completeness.
  for (const [dr, dc] of DIAG) {
    if (inBoard(r + dr, c + dc) && mine(b[(r + dr) * 9 + c + dc], A)) return true;
    const rr = r + 2 * dr;
    const cc = c + 2 * dc;
    if (inBoard(rr, cc) && mine(b[rr * 9 + cc], E) && b[(r + dr) * 9 + c + dc] === 0) return true;
  }
  return false;
}

export function inCheck(b: number[], side: PlayerId): boolean {
  const g = generalAt(b, side);
  return g < 0 || attacked(b, g, (1 - side) as PlayerId);
}

const CACHE = new WeakMap<XiangqiState, XiangqiMove[]>();

/** Every legal move: pseudo moves that do not leave the mover's general attacked. */
export function movesOf(s: XiangqiState): XiangqiMove[] {
  const hit = CACHE.get(s);
  if (hit) return hit;
  const out: XiangqiMove[] = [];
  const b = s.board;
  for (let from = 0; from < 90; from++) {
    const v = b[from];
    if (v === 0 || sideOf(v) !== s.toMove) continue;
    for (const to of pseudoTargets(b, from)) {
      const saved = b[to];
      b[to] = v;
      b[from] = 0;
      const ok = !inCheck(b, s.toMove);
      b[from] = v;
      b[to] = saved;
      if (ok) out.push({ from, to });
    }
  }
  CACHE.set(s, out);
  return out;
}

export function applyMove(s: XiangqiState, mv: XiangqiMove): XiangqiState {
  const board = s.board.slice();
  const captured = board[mv.to] !== 0;
  board[mv.to] = board[mv.from];
  board[mv.from] = 0;
  return { ...s, board, toMove: (1 - s.toMove) as PlayerId, ply: s.ply + 1, quiet: captured ? 0 : s.quiet + 1 };
}

export function gameResult(s: XiangqiState): GameResult | null {
  if (movesOf(s).length === 0) {
    const loser = s.toMove;
    const w = (1 - loser) as PlayerId;
    if (inCheck(s.board, loser)) return { winner: w, ruleId: "win", reason: `${PLAYER_NAMES[w]} checkmated the ${PLAYER_NAMES[loser].toLowerCase()} general` };
    if (s.options.stalemateDraw) return { winner: null, ruleId: "win", reason: `${PLAYER_NAMES[loser]} has no legal move: stalemate` };
    return { winner: w, ruleId: "win", reason: `${PLAYER_NAMES[loser]} has no legal move left` };
  }
  if (s.ply >= MAX_PLIES || s.quiet >= QUIET_LIMIT) return { winner: null, ruleId: "limit", reason: "the game hit the length limit" };
  return null;
}

export function legalMoves(s: XiangqiState): XiangqiMove[] {
  return gameResult(s) ? [] : movesOf(s);
}

export function moveNotation(s: XiangqiState, mv: XiangqiMove): string {
  const v = s.board[mv.from];
  return `${PIECE_LETTERS[kindOf(v)]}${cellName(mv.from)}${s.board[mv.to] ? "x" : "-"}${cellName(mv.to)}`;
}

export function moveRuleIds(s: XiangqiState, mv: XiangqiMove): string[] {
  const k = kindOf(s.board[mv.from]);
  const ids = [["", "general", "advisor", "elephant", "horse", "chariot", "cannon", "soldier"][k]];
  if (s.ply === 0) ids.unshift("setup");
  if (s.board[mv.to]) ids.push("capture");
  const after = applyMove(s, mv);
  if (inCheck(after.board, after.toMove)) ids.push("check");
  return ids;
}

/** Piece values (soldiers double once across the river); rough, from common teaching tables. */
export const VALUES = [0, 0, 2, 2, 4, 9, 4.5, 1];

export function material(b: number[], side: PlayerId): number {
  let m = 0;
  for (let c = 0; c < 90; c++) {
    const v = b[c];
    if (v === 0 || sideOf(v) !== side) continue;
    const k = kindOf(v);
    m += k === S && !ownHalf(side, rowOf(c)) ? 2 : VALUES[k];
  }
  return m;
}

/** Rough chance that `player` wins: material, plus a little for central and advanced pieces. Weights are guesses. */
export function heuristic(s: XiangqiState, player: PlayerId): number {
  const b = s.board;
  let z = 0;
  for (let c = 0; c < 90; c++) {
    const v = b[c];
    if (v === 0) continue;
    const side = sideOf(v);
    const k = kindOf(v);
    let val = k === S && !ownHalf(side, rowOf(c)) ? 2 : VALUES[k];
    if (k === H || k === C || k === R) {
      const adv = side === 0 ? 9 - rowOf(c) : rowOf(c);
      val += 0.04 * adv + 0.05 * (4 - Math.abs(colOf(c) - 4));
    }
    if (k === S && !ownHalf(side, rowOf(c))) val += 0.03 * (4 - Math.abs(colOf(c) - 4));
    z += side === player ? val : -val;
  }
  if (inCheck(b, s.toMove)) z += s.toMove === player ? -0.3 : 0.3;
  return 1 / (1 + Math.exp(-z / 3));
}

export const xiangqiEngine: GameEngine<XiangqiState, XiangqiMove> = {
  gameId: "xiangqi",
  currentPlayer: (s) => s.toMove,
  legalMoves,
  apply: applyMove,
  result: gameResult,
  moveKey: (mv) => `${mv.from}-${mv.to}`,
  ruleIds: moveRuleIds,
  heuristic,
};

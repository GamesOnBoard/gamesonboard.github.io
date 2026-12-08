import type { GameEngine, GameResult, PlayerId } from "../../core/game";
import type { ChessOptions } from "./options";

/**
 * Chess on an 8x8 array. cell = row * 8 + col, row 0 is rank 8 (Black's back
 * rank), so a1 = 56. Pieces: positive White, negative Black:
 * 1 pawn, 2 knight, 3 bishop, 4 rook, 5 queen, 6 king. White (seat 0) moves first.
 */
export interface ChessState {
  options: ChessOptions;
  board: number[];
  toMove: PlayerId;
  /** Castling rights: bit 1 White king side, 2 White queen side, 4 Black king side, 8 Black queen side. */
  castling: number;
  /** En passant target square, or -1. */
  ep: number;
  /** Plies since the last capture or pawn move. */
  quiet: number;
  ply: number;
  /** Position keys since the last irreversible move, for repetition. */
  keys: string[];
}

export interface ChessMove {
  from: number;
  to: number;
  /** Promotion piece kind (2..5), or 0. */
  promo: number;
}

export const PLAYER_NAMES = ["White", "Black"] as const;
export const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
export const PIECE_NAMES = ["", "pawn", "knight", "bishop", "rook", "queen", "king"];
export const PIECE_LETTERS = ["", "", "N", "B", "R", "Q", "K"];
export const MAX_PLIES = 300;
const FILES = "abcdefgh";

export const rowOf = (c: number) => c >> 3;
export const colOf = (c: number) => c & 7;
export const sideOf = (v: number): PlayerId => (v > 0 ? 0 : 1);
export const kindOf = (v: number) => Math.abs(v);
export const cellName = (c: number) => FILES[colOf(c)] + String(8 - rowOf(c));
export const parseCell = (n: string) => (8 - Number(n[1])) * 8 + FILES.indexOf(n[0]);

function positionKey(s: Pick<ChessState, "board" | "toMove" | "castling" | "ep">): string {
  return s.board.join(",") + "|" + s.toMove + s.castling + "|" + s.ep;
}

export function initialState(options: ChessOptions): ChessState {
  const board = new Array(64).fill(0);
  const back = [R, N, B, Q, K, B, N, R];
  for (let c = 0; c < 8; c++) {
    if (!options.pawnsOnly || back[c] === K) {
      board[c] = -back[c];
      board[56 + c] = back[c];
    }
    board[8 + c] = -P;
    board[48 + c] = P;
  }
  const castling = options.noCastling || options.pawnsOnly ? 0 : 15;
  const s = { options, board, toMove: 0 as PlayerId, castling, ep: -1, quiet: 0, ply: 0, keys: [] as string[] };
  s.keys = [positionKey(s)];
  return s;
}

/** Build a position from 8 rows written from rank 8 down; White upper case (PNBRQK), Black lower case. */
export function customState(options: ChessOptions, rows: string[], toMove: PlayerId, castling = 0, ep = -1): ChessState {
  const board = new Array(64).fill(0);
  rows.forEach((row, r) =>
    [...row].forEach((ch, c) => {
      const k = "PNBRQK".indexOf(ch.toUpperCase()) + 1;
      if (k > 0) board[r * 8 + c] = ch === ch.toUpperCase() ? k : -k;
    }),
  );
  const s = { options, board, toMove, castling, ep, quiet: 0, ply: 0, keys: [] as string[] };
  s.keys = [positionKey(s)];
  return s;
}

const KNIGHT = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]] as const;
const KING = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]] as const;
const ROOK = [[-1, 0], [1, 0], [0, -1], [0, 1]] as const;
const BISHOP = [[-1, -1], [-1, 1], [1, -1], [1, 1]] as const;
const inB = (r: number, c: number) => r >= 0 && r < 8 && c >= 0 && c < 8;

/** Is `cell` attacked by side `by`? */
export function attacked(b: number[], cell: number, by: PlayerId): boolean {
  const r = rowOf(cell);
  const c = colOf(cell);
  const sign = by === 0 ? 1 : -1;
  // Pawns: a White pawn attacks upward (towards row - 1), so it sits one row below.
  const pr = by === 0 ? r + 1 : r - 1;
  for (const dc of [-1, 1]) if (inB(pr, c + dc) && b[pr * 8 + c + dc] === sign * P) return true;
  for (const [dr, dc] of KNIGHT) if (inB(r + dr, c + dc) && b[(r + dr) * 8 + c + dc] === sign * N) return true;
  for (const [dr, dc] of KING) if (inB(r + dr, c + dc) && b[(r + dr) * 8 + c + dc] === sign * K) return true;
  for (const [dirs, a, q] of [[ROOK, R, Q], [BISHOP, B, Q]] as const)
    for (const [dr, dc] of dirs) {
      let rr = r + dr;
      let cc = c + dc;
      while (inB(rr, cc)) {
        const v = b[rr * 8 + cc];
        if (v !== 0) {
          if (v === sign * a || v === sign * q) return true;
          break;
        }
        rr += dr;
        cc += dc;
      }
    }
  return false;
}

export const kingAt = (b: number[], side: PlayerId) => b.indexOf(side === 0 ? K : -K);
export const inCheck = (b: number[], side: PlayerId) => attacked(b, kingAt(b, side), (1 - side) as PlayerId);

function pseudoMoves(s: ChessState): ChessMove[] {
  const b = s.board;
  const me = s.toMove;
  const out: ChessMove[] = [];
  const add = (from: number, to: number) => {
    const v = b[from];
    if (kindOf(v) === P && (rowOf(to) === 0 || rowOf(to) === 7)) for (const promo of [Q, N, R, B]) out.push({ from, to, promo });
    else out.push({ from, to, promo: 0 });
  };
  for (let from = 0; from < 64; from++) {
    const v = b[from];
    if (v === 0 || sideOf(v) !== me) continue;
    const r = rowOf(from);
    const c = colOf(from);
    const k = kindOf(v);
    const enemy = (t: number) => t !== 0 && sideOf(t) !== me;
    if (k === P) {
      const dir = me === 0 ? -1 : 1;
      const one = from + dir * 8;
      if (inB(r + dir, c) && b[one] === 0) {
        add(from, one);
        const start = me === 0 ? 6 : 1;
        if (r === start && b[one + dir * 8] === 0) add(from, one + dir * 8);
      }
      for (const dc of [-1, 1]) {
        if (!inB(r + dir, c + dc)) continue;
        const t = (r + dir) * 8 + c + dc;
        if (enemy(b[t]) || t === s.ep) add(from, t);
      }
    } else if (k === N || k === K) {
      for (const [dr, dc] of k === N ? KNIGHT : KING) {
        if (!inB(r + dr, c + dc)) continue;
        const t = (r + dr) * 8 + c + dc;
        if (b[t] === 0 || enemy(b[t])) add(from, t);
      }
      if (k === K && s.castling) {
        const home = me === 0 ? 60 : 4;
        const ks = me === 0 ? 1 : 4;
        const qs = me === 0 ? 2 : 8;
        const foe = (1 - me) as PlayerId;
        if (from === home && !attacked(b, home, foe)) {
          if (s.castling & ks && b[home + 1] === 0 && b[home + 2] === 0 && !attacked(b, home + 1, foe) && !attacked(b, home + 2, foe)) out.push({ from, to: home + 2, promo: 0 });
          if (s.castling & qs && b[home - 1] === 0 && b[home - 2] === 0 && b[home - 3] === 0 && !attacked(b, home - 1, foe) && !attacked(b, home - 2, foe)) out.push({ from, to: home - 2, promo: 0 });
        }
      }
    } else {
      const dirs = k === R ? ROOK : k === B ? BISHOP : [...ROOK, ...BISHOP];
      for (const [dr, dc] of dirs) {
        let rr = r + dr;
        let cc = c + dc;
        while (inB(rr, cc)) {
          const t = rr * 8 + cc;
          if (b[t] === 0) add(from, t);
          else {
            if (enemy(b[t])) add(from, t);
            break;
          }
          rr += dr;
          cc += dc;
        }
      }
    }
  }
  return out;
}

const CASTLE_MASK: Record<number, number> = { 63: ~1, 56: ~2, 60: ~3, 7: ~4, 0: ~8, 4: ~12 };

/** Board only (no bookkeeping), used for check tests and by applyMove. */
function moveBoard(s: ChessState, mv: ChessMove): number[] {
  const b = s.board.slice();
  const v = b[mv.from];
  const k = kindOf(v);
  if (k === P && mv.to === s.ep) b[mv.to + (s.toMove === 0 ? 8 : -8)] = 0;
  if (k === K && Math.abs(mv.to - mv.from) === 2) {
    const rookFrom = mv.to > mv.from ? mv.from + 3 : mv.from - 4;
    const rookTo = mv.to > mv.from ? mv.from + 1 : mv.from - 1;
    b[rookTo] = b[rookFrom];
    b[rookFrom] = 0;
  }
  b[mv.to] = mv.promo ? (v > 0 ? mv.promo : -mv.promo) : v;
  b[mv.from] = 0;
  return b;
}

const CACHE = new WeakMap<ChessState, ChessMove[]>();

export function movesOf(s: ChessState): ChessMove[] {
  const hit = CACHE.get(s);
  if (hit) return hit;
  const out = pseudoMoves(s).filter((m) => !inCheck(moveBoard(s, m), s.toMove));
  CACHE.set(s, out);
  return out;
}

export function isCapture(s: ChessState, mv: ChessMove): boolean {
  return s.board[mv.to] !== 0 || (kindOf(s.board[mv.from]) === P && mv.to === s.ep);
}

export function applyMove(s: ChessState, mv: ChessMove): ChessState {
  const board = moveBoard(s, mv);
  const k = kindOf(s.board[mv.from]);
  let castling = s.castling;
  castling &= CASTLE_MASK[mv.from] ?? 15;
  castling &= CASTLE_MASK[mv.to] ?? 15;
  const ep = k === P && Math.abs(mv.to - mv.from) === 16 ? (mv.to + mv.from) / 2 : -1;
  const irreversible = k === P || isCapture(s, mv);
  const next = { ...s, board, toMove: (1 - s.toMove) as PlayerId, castling, ep, quiet: irreversible ? 0 : s.quiet + 1, ply: s.ply + 1, keys: [] as string[] };
  next.keys = irreversible ? [positionKey(next)] : [...s.keys, positionKey(next)];
  return next;
}

function insufficient(b: number[]): boolean {
  const minors: number[] = [];
  for (let c = 0; c < 64; c++) {
    const k = kindOf(b[c]);
    if (k === 0 || k === K) continue;
    if (k === P || k === R || k === Q) return false;
    minors.push(c);
  }
  return minors.length <= 1;
}

export function gameResult(s: ChessState): GameResult | null {
  if (movesOf(s).length === 0) {
    const loser = s.toMove;
    const w = (1 - loser) as PlayerId;
    if (inCheck(s.board, loser)) return { winner: w, ruleId: "win", reason: `${PLAYER_NAMES[w]} checkmated ${PLAYER_NAMES[loser]}` };
    if (s.options.stalemateWins) return { winner: w, ruleId: "draw", reason: `${PLAYER_NAMES[w]} stalemated ${PLAYER_NAMES[loser]}, a win under this rule` };
    return { winner: null, ruleId: "draw", reason: `${PLAYER_NAMES[loser]} has no legal move: stalemate` };
  }
  if (insufficient(s.board)) return { winner: null, ruleId: "draw", reason: "neither side has enough pieces left to checkmate" };
  const key = s.keys[s.keys.length - 1];
  if (s.keys.filter((k) => k === key).length >= 3) return { winner: null, ruleId: "draw", reason: "the same position came up three times" };
  if (s.quiet >= 100) return { winner: null, ruleId: "draw", reason: "50 moves passed without a capture or pawn move" };
  if (s.ply >= MAX_PLIES) return { winner: null, ruleId: "limit", reason: "the game hit the length limit" };
  return null;
}

export function legalMoves(s: ChessState): ChessMove[] {
  return gameResult(s) ? [] : movesOf(s);
}

/** Standard algebraic notation (SAN), e.g. Nf3, exd5, O-O, e8=Q+. */
export function moveNotation(s: ChessState, mv: ChessMove): string {
  const v = s.board[mv.from];
  const k = kindOf(v);
  let san: string;
  if (k === K && Math.abs(mv.to - mv.from) === 2) san = mv.to > mv.from ? "O-O" : "O-O-O";
  else {
    const cap = isCapture(s, mv);
    if (k === P) san = (cap ? FILES[colOf(mv.from)] + "x" : "") + cellName(mv.to) + (mv.promo ? "=" + PIECE_LETTERS[mv.promo] : "");
    else {
      const twins = movesOf(s).filter((m) => m.to === mv.to && m.from !== mv.from && s.board[m.from] === v);
      let dis = "";
      if (twins.length) {
        if (!twins.some((m) => colOf(m.from) === colOf(mv.from))) dis = FILES[colOf(mv.from)];
        else if (!twins.some((m) => rowOf(m.from) === rowOf(mv.from))) dis = String(8 - rowOf(mv.from));
        else dis = cellName(mv.from);
      }
      san = PIECE_LETTERS[k] + dis + (cap ? "x" : "") + cellName(mv.to);
    }
  }
  const after = applyMove(s, mv);
  if (inCheck(after.board, after.toMove)) san += movesOf(after).length === 0 ? "#" : "+";
  return san;
}

export function moveRuleIds(s: ChessState, mv: ChessMove): string[] {
  const k = kindOf(s.board[mv.from]);
  const ids = [PIECE_NAMES[k]];
  if (s.ply === 0) ids.unshift("setup");
  if (k === K && Math.abs(mv.to - mv.from) === 2) ids.push("castle");
  if (k === P && mv.to === s.ep) ids.push("enpassant");
  if (mv.promo) ids.push("promote");
  if (isCapture(s, mv)) ids.push("capture");
  if (inCheck(applyMove(s, mv).board, (1 - s.toMove) as PlayerId)) ids.push("check");
  return ids;
}

export const VALUES = [0, 1, 3, 3.2, 5, 9, 0];

export function material(b: number[], side: PlayerId): number {
  let m = 0;
  for (const v of b) if (v !== 0 && sideOf(v) === side) m += VALUES[kindOf(v)];
  return m;
}

/** Rough chance that `player` wins: material plus small bonuses for centre control, development and pawn advance. Weights are guesses. */
export function heuristic(s: ChessState, player: PlayerId): number {
  const b = s.board;
  let z = 0;
  let heavy = 0;
  for (const v of b) if (kindOf(v) >= N && kindOf(v) <= Q) heavy++;
  const endgame = heavy <= 4;
  for (let c = 0; c < 64; c++) {
    const v = b[c];
    if (v === 0) continue;
    const side = sideOf(v);
    const k = kindOf(v);
    const r = rowOf(c);
    const col = colOf(c);
    const centre = 3.5 - Math.max(Math.abs(r - 3.5), Math.abs(col - 3.5));
    let val = VALUES[k];
    const adv = side === 0 ? 6 - r : r - 1;
    if (k === P) val += (endgame ? 0.12 : 0.04) * adv * adv * 0.25 + (col >= 2 && col <= 5 ? 0.04 * adv : 0);
    else if (k === N || k === B) val += 0.08 * centre - (r === (side === 0 ? 7 : 0) ? 0.15 : 0);
    else if (k === Q) val += 0.02 * centre;
    else if (k === K) val += endgame ? 0.1 * centre : -0.08 * centre + ((side === 0 ? r === 7 : r === 0) && (col <= 2 || col >= 6) ? 0.3 : 0);
    z += side === player ? val : -val;
  }
  // Mop-up: when one side is clearly ahead late in the game, drive the lone king to the edge and bring our king close.
  // Big leads are squeezed so the estimate never saturates and smaller plans still count.
  const raw = z;
  z = Math.max(-10, Math.min(10, z)) + 0.05 * z;
  if (endgame && Math.abs(raw) > 2) {
    const strong: PlayerId = raw > 0 ? player : ((1 - player) as PlayerId);
    const weakK = kingAt(b, (1 - strong) as PlayerId);
    const strongK = kingAt(b, strong);
    const edge = Math.max(Math.abs(rowOf(weakK) - 3.5), Math.abs(colOf(weakK) - 3.5));
    const near = Math.max(Math.abs(rowOf(weakK) - rowOf(strongK)), Math.abs(colOf(weakK) - colOf(strongK)));
    const mop = 0.4 * edge + 0.15 * (7 - near);
    z += strong === player ? mop : -mop;
  }
  if (inCheck(b, s.toMove)) z += s.toMove === player ? -0.2 : 0.2;
  return 1 / (1 + Math.exp(-z / 2.5));
}

export const chessEngine: GameEngine<ChessState, ChessMove> = {
  gameId: "chess",
  currentPlayer: (s) => s.toMove,
  legalMoves,
  apply: applyMove,
  result: gameResult,
  moveKey: (mv) => `${mv.from}-${mv.to}-${mv.promo}`,
  ruleIds: moveRuleIds,
  heuristic,
};

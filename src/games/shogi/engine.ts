import type { GameEngine, GameResult, PlayerId } from "../../core/game";
import type { ShogiOptions } from "./options";

/**
 * Shogi on 9x9. cell = row * 9 + col; row 0 is rank a (Gote's back rank),
 * col 0 is file 9. Names follow Western shogi notation: file number then rank
 * letter, so Sente's king starts on 5i. Pieces: positive Sente (seat 0, at the
 * bottom), negative Gote. Kinds 1 pawn, 2 lance, 3 knight, 4 silver, 5 gold,
 * 6 bishop, 7 rook, 8 king; promoted = kind + 8 (9 tokin ... 15 dragon).
 */
export interface ShogiState {
  options: ShogiOptions;
  board: number[];
  /** hands[seat][kind] for kinds 1..7. */
  hands: number[][];
  toMove: PlayerId;
  ply: number;
  keys: string[];
}

/** A board move (from >= 0) or a drop (from = -1, drop = kind). */
export interface ShogiMove {
  from: number;
  to: number;
  promo: boolean;
  drop: number;
}

export const PLAYER_NAMES = ["Sente", "Gote"] as const;
export const PAWN = 1, LANCE = 2, KNIGHT = 3, SILVER = 4, GOLD = 5, BISHOP = 6, ROOK = 7, KING = 8;
export const PROMOTED = 8;
export const PIECE_NAMES: Record<number, string> = {
  1: "pawn", 2: "lance", 3: "knight", 4: "silver", 5: "gold", 6: "bishop", 7: "rook", 8: "king",
  9: "tokin", 10: "promoted lance", 11: "promoted knight", 12: "promoted silver", 14: "horse", 15: "dragon",
};
export const PIECE_LETTERS: Record<number, string> = { 1: "P", 2: "L", 3: "N", 4: "S", 5: "G", 6: "B", 7: "R", 8: "K", 9: "+P", 10: "+L", 11: "+N", 12: "+S", 14: "+B", 15: "+R" };
export const MAX_PLIES = 300;
const RANKS = "abcdefghi";

export const rowOf = (c: number) => Math.floor(c / 9);
export const colOf = (c: number) => c % 9;
export const sideOf = (v: number): PlayerId => (v > 0 ? 0 : 1);
export const kindOf = (v: number) => Math.abs(v);
export const baseKind = (k: number) => (k > PROMOTED ? k - PROMOTED : k);
export const cellName = (c: number) => String(9 - colOf(c)) + RANKS[rowOf(c)];
export const parseCell = (n: string) => RANKS.indexOf(n[1]) * 9 + (9 - Number(n[0]));

const key = (s: Pick<ShogiState, "board" | "hands" | "toMove">) => s.board.join(",") + "|" + s.hands.map((h) => h.join("")).join("/") + s.toMove;

export function firstMover(o: ShogiOptions): PlayerId {
  return o.rookHandicap || o.bishopHandicap ? 1 : 0;
}

export function initialState(options: ShogiOptions): ShogiState {
  const board = new Array(81).fill(0);
  const back = [LANCE, KNIGHT, SILVER, GOLD, KING, GOLD, SILVER, KNIGHT, LANCE];
  back.forEach((k, c) => {
    board[c] = -k;
    board[72 + c] = k;
  });
  for (let c = 0; c < 9; c++) {
    board[18 + c] = -PAWN;
    board[54 + c] = PAWN;
  }
  // Gote's rook on 2b (col 7, row 1), bishop on 8b; Sente's rook on 2h, bishop on 8h.
  board[9 + 1] = options.rookHandicap ? 0 : -ROOK;
  board[9 + 7] = options.bishopHandicap ? 0 : -BISHOP;
  board[63 + 1] = BISHOP;
  board[63 + 7] = ROOK;
  const s = { options, board, hands: [new Array(8).fill(0), new Array(8).fill(0)], toMove: firstMover(options), ply: 0, keys: [] as string[] };
  s.keys = [key(s)];
  return s;
}

/** Rows written from rank a down: Sente upper case, Gote lower case, letters PLNSGBRK, "+" before a promoted piece. */
export function customState(options: ShogiOptions, rows: string[], toMove: PlayerId, hands: number[][] = [new Array(8).fill(0), new Array(8).fill(0)]): ShogiState {
  const board = new Array(81).fill(0);
  rows.forEach((row, r) => {
    let c = 0;
    let promo = false;
    for (const ch of row) {
      if (ch === "+") {
        promo = true;
        continue;
      }
      const k = "PLNSGBRK".indexOf(ch.toUpperCase()) + 1;
      if (k > 0) board[r * 9 + c] = (ch === ch.toUpperCase() ? 1 : -1) * (k + (promo ? PROMOTED : 0));
      promo = false;
      c++;
    }
  });
  const s = { options, board, hands, toMove, ply: 0, keys: [] as string[] };
  s.keys = [key(s)];
  return s;
}

// Step patterns for Sente (row - 1 is forward); Gote mirrors them.
const GOLD_STEPS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, 0]];
const STEPS: Record<number, number[][]> = {
  [PAWN]: [[-1, 0]],
  [KNIGHT]: [[-2, -1], [-2, 1]],
  [SILVER]: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 1]],
  [GOLD]: GOLD_STEPS,
  [KING]: [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]],
  9: GOLD_STEPS, 10: GOLD_STEPS, 11: GOLD_STEPS, 12: GOLD_STEPS,
  14: [[-1, 0], [1, 0], [0, -1], [0, 1]],
  15: [[-1, -1], [-1, 1], [1, -1], [1, 1]],
};
const SLIDES: Record<number, number[][]> = {
  [LANCE]: [[-1, 0]],
  [BISHOP]: [[-1, -1], [-1, 1], [1, -1], [1, 1]],
  [ROOK]: [[-1, 0], [1, 0], [0, -1], [0, 1]],
  14: [[-1, -1], [-1, 1], [1, -1], [1, 1]],
  15: [[-1, 0], [1, 0], [0, -1], [0, 1]],
};
const inB = (r: number, c: number) => r >= 0 && r < 9 && c >= 0 && c < 9;

/** Targets of the piece on `from` (ignoring checks). */
export function targets(b: number[], from: number): number[] {
  const v = b[from];
  const side = sideOf(v);
  const k = kindOf(v);
  const f = side === 0 ? 1 : -1;
  const r = rowOf(from);
  const c = colOf(from);
  const out: number[] = [];
  for (const [dr, dc] of STEPS[k] ?? []) {
    const rr = r + dr * f;
    const cc = c + dc * f;
    if (!inB(rr, cc)) continue;
    const t = b[rr * 9 + cc];
    if (t === 0 || sideOf(t) !== side) out.push(rr * 9 + cc);
  }
  for (const [dr, dc] of SLIDES[k] ?? []) {
    let rr = r + dr * f;
    let cc = c + dc * f;
    while (inB(rr, cc)) {
      const t = b[rr * 9 + cc];
      if (t === 0) out.push(rr * 9 + cc);
      else {
        if (sideOf(t) !== side) out.push(rr * 9 + cc);
        break;
      }
      rr += dr * f;
      cc += dc * f;
    }
  }
  return out;
}

const has = (list: number[][] | undefined, dr: number, dc: number) => !!list && list.some(([a, b]) => a === dr && b === dc);

export function attacked(b: number[], cell: number, by: PlayerId): boolean {
  const f = by === 0 ? 1 : -1;
  const r = rowOf(cell);
  const c = colOf(cell);
  // Steps and slides: walk out from the cell in each of the eight directions.
  for (const [dr, dc] of [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]) {
    let rr = r + dr;
    let cc = c + dc;
    let dist = 1;
    while (inB(rr, cc)) {
      const v = b[rr * 9 + cc];
      if (v !== 0) {
        if (sideOf(v) === by) {
          const k = kindOf(v);
          // The attacker moves from its square back toward the cell: direction (-dr, -dc) in board terms.
          const mr = -dr * f;
          const mc = -dc * f;
          if (dist === 1 && has(STEPS[k], mr, mc)) return true;
          if (has(SLIDES[k], mr, mc)) return true;
        }
        break;
      }
      rr += dr;
      cc += dc;
      dist++;
    }
  }
  // Knights attack from two ranks behind the cell (from the knight's point of view).
  for (const dc of [-1, 1]) {
    const rr = r + 2 * f;
    const cc = c + dc;
    if (inB(rr, cc) && b[rr * 9 + cc] === f * KNIGHT) return true;
  }
  return false;
}

export const kingAt = (b: number[], side: PlayerId) => b.indexOf(side === 0 ? KING : -KING);
export const inCheck = (b: number[], side: PlayerId) => attacked(b, kingAt(b, side), (1 - side) as PlayerId);

const inZone = (side: PlayerId, r: number) => (side === 0 ? r <= 2 : r >= 6);
/** Rows from the far edge (0 = last rank) for the mover. */
const fromFar = (side: PlayerId, r: number) => (side === 0 ? r : 8 - r);
/** A piece of this kind would have no legal move here, so it must promote (or may not be dropped). */
const dead = (k: number, side: PlayerId, r: number) => ((k === PAWN || k === LANCE) && fromFar(side, r) === 0) || (k === KNIGHT && fromFar(side, r) <= 1);

function moveBoard(s: ShogiState, mv: ShogiMove): { board: number[]; hands: number[][] } {
  const board = s.board.slice();
  const hands = s.hands.map((h) => h.slice());
  const sign = s.toMove === 0 ? 1 : -1;
  if (mv.from < 0) {
    board[mv.to] = sign * mv.drop;
    hands[s.toMove][mv.drop]--;
  } else {
    const taken = board[mv.to];
    if (taken) hands[s.toMove][baseKind(kindOf(taken))]++;
    const k = kindOf(board[mv.from]);
    board[mv.to] = sign * (mv.promo ? k + PROMOTED : k);
    board[mv.from] = 0;
  }
  return { board, hands };
}

function pseudoMoves(s: ShogiState): ShogiMove[] {
  const b = s.board;
  const me = s.toMove;
  const out: ShogiMove[] = [];
  for (let from = 0; from < 81; from++) {
    const v = b[from];
    if (v === 0 || sideOf(v) !== me) continue;
    const k = kindOf(v);
    const canPromote = k <= ROOK && k !== GOLD;
    for (const to of targets(b, from)) {
      const zone = inZone(me, rowOf(from)) || inZone(me, rowOf(to));
      if (canPromote && zone) out.push({ from, to, promo: true, drop: 0 });
      if (!(canPromote && zone && dead(k, me, rowOf(to)))) out.push({ from, to, promo: false, drop: 0 });
    }
  }
  const hand = s.hands[me];
  if (hand.some((n) => n > 0)) {
    const pawnFiles = new Set<number>();
    for (let c = 0; c < 81; c++) if (b[c] === (me === 0 ? PAWN : -PAWN)) pawnFiles.add(colOf(c));
    for (let kind = 1; kind <= ROOK; kind++) {
      if (!hand[kind]) continue;
      for (let to = 0; to < 81; to++) {
        if (b[to] !== 0 || dead(kind, me, rowOf(to))) continue;
        if (kind === PAWN && pawnFiles.has(colOf(to))) continue;
        out.push({ from: -1, to, promo: false, drop: kind });
      }
    }
  }
  return out;
}

const CACHE = new WeakMap<ShogiState, ShogiMove[]>();

export function movesOf(s: ShogiState): ShogiMove[] {
  const hit = CACHE.get(s);
  if (hit) return hit;
  const out: ShogiMove[] = [];
  const foe = (1 - s.toMove) as PlayerId;
  for (const m of pseudoMoves(s)) {
    const { board, hands } = moveBoard(s, m);
    if (inCheck(board, s.toMove)) continue;
    // A pawn drop may not give immediate checkmate.
    if (m.drop === PAWN && kingAt(board, foe) === m.to + (s.toMove === 0 ? -9 : 9)) {
      const next = { ...s, board, hands, toMove: foe, ply: s.ply + 1, keys: [] };
      if (movesOf(next).length === 0) continue;
    }
    out.push(m);
  }
  CACHE.set(s, out);
  return out;
}

export function applyMove(s: ShogiState, mv: ShogiMove): ShogiState {
  const { board, hands } = moveBoard(s, mv);
  const next = { ...s, board, hands, toMove: (1 - s.toMove) as PlayerId, ply: s.ply + 1, keys: [] as string[] };
  next.keys = [...s.keys, key(next)];
  return next;
}

export function gameResult(s: ShogiState): GameResult | null {
  if (movesOf(s).length === 0) {
    const w = (1 - s.toMove) as PlayerId;
    return { winner: w, ruleId: "win", reason: `${PLAYER_NAMES[w]} checkmated ${PLAYER_NAMES[s.toMove]}` };
  }
  const k = s.keys[s.keys.length - 1];
  if (s.keys.filter((x) => x === k).length >= 4) return { winner: null, ruleId: "repetition", reason: "the same position came up four times" };
  if (s.ply >= MAX_PLIES) return { winner: null, ruleId: "limit", reason: "the game hit the length limit" };
  return null;
}

export function legalMoves(s: ShogiState): ShogiMove[] {
  return gameResult(s) ? [] : movesOf(s);
}

/** Western notation: P-7f, Bx2b+, S*5e, N-3c= (declined promotion). */
export function moveNotation(s: ShogiState, mv: ShogiMove): string {
  if (mv.from < 0) return `${PIECE_LETTERS[mv.drop]}*${cellName(mv.to)}`;
  const k = kindOf(s.board[mv.from]);
  const cap = s.board[mv.to] !== 0;
  const canPromote = k <= ROOK && k !== GOLD && (inZone(s.toMove, rowOf(mv.from)) || inZone(s.toMove, rowOf(mv.to)));
  const twins = movesOf(s).filter((m) => m.from >= 0 && m.to === mv.to && m.from !== mv.from && s.board[m.from] === s.board[mv.from]);
  return `${PIECE_LETTERS[k]}${twins.length ? cellName(mv.from) : ""}${cap ? "x" : "-"}${cellName(mv.to)}${mv.promo ? "+" : canPromote ? "=" : ""}`;
}

export function moveRuleIds(s: ShogiState, mv: ShogiMove): string[] {
  const ids: string[] = [];
  if (s.ply === 0) ids.push("setup");
  if (mv.from < 0) ids.push("drop");
  else {
    ids.push("move");
    if (s.board[mv.to]) ids.push("capture");
    if (mv.promo) ids.push("promote");
  }
  if (inCheck(applyMove(s, mv).board, (1 - s.toMove) as PlayerId)) ids.push("check");
  return ids;
}

/** Common teaching values; pieces in hand count a little more (they can be dropped anywhere). */
export const VALUES: Record<number, number> = { 1: 1, 2: 3, 3: 4, 4: 5, 5: 6, 6: 8, 7: 10, 8: 0, 9: 6, 10: 6, 11: 6, 12: 6, 14: 11, 15: 13 };

export function material(s: ShogiState, side: PlayerId): number {
  let m = 0;
  for (const v of s.board) if (v !== 0 && sideOf(v) === side) m += VALUES[kindOf(v)];
  for (let k = 1; k <= ROOK; k++) m += s.hands[side][k] * VALUES[k] * 1.1;
  return m;
}

/** Rough chance that `player` wins: material plus king safety (own golds and silvers near the king, enemy pieces near it). Weights are guesses. */
export function heuristic(s: ShogiState, player: PlayerId): number {
  let z = material(s, player) - material(s, (1 - player) as PlayerId);
  for (const side of [0, 1] as PlayerId[]) {
    const kc = kingAt(s.board, side);
    if (kc < 0) continue;
    let safety = 0;
    for (let c = 0; c < 81; c++) {
      const v = s.board[c];
      if (v === 0) continue;
      const d = Math.max(Math.abs(rowOf(c) - rowOf(kc)), Math.abs(colOf(c) - colOf(kc)));
      if (d > 2) continue;
      const k = kindOf(v);
      if (sideOf(v) === side && (k === GOLD || k === SILVER || k > PROMOTED)) safety += 0.5;
      else if (sideOf(v) !== side) safety -= k === PAWN ? 0.5 : 1;
    }
    z += side === player ? 0.5 * safety : -0.5 * safety;
  }
  // Advance: pawns, silvers and knights moving up the board, and any piece close to the enemy king.
  for (let c = 0; c < 81; c++) {
    const v = s.board[c];
    if (v === 0) continue;
    const side = sideOf(v);
    const k = kindOf(v);
    const adv = side === 0 ? 6 - rowOf(c) : rowOf(c) - 2;
    let bonus = 0;
    if (k === PAWN || k === SILVER || k === KNIGHT) bonus += 0.08 * adv;
    const ek = kingAt(s.board, (1 - side) as PlayerId);
    if (ek >= 0 && k !== KING && k !== PAWN) {
      const d = Math.max(Math.abs(rowOf(c) - rowOf(ek)), Math.abs(colOf(c) - colOf(ek)));
      if (d <= 3) bonus += 0.25 * (4 - d);
    }
    z += side === player ? bonus : -bonus;
  }
  if (inCheck(s.board, s.toMove)) z += s.toMove === player ? -0.8 : 0.8;
  z = Math.max(-15, Math.min(15, z)) + 0.05 * z;
  return 1 / (1 + Math.exp(-z / 4));
}

/** Shortlist for search: every board move, plus drops near either king or that capture-threaten (keeps depth affordable). */
export function searchMoves(s: ShogiState): ShogiMove[] {
  const all = movesOf(s);
  if (all.length <= 40) return all;
  const kings = [kingAt(s.board, 0), kingAt(s.board, 1)];
  return all.filter((m) => {
    if (m.from >= 0) return !(m.promo === false && all.some((x) => x.from === m.from && x.to === m.to && x.promo));
    return kings.some((k) => Math.max(Math.abs(rowOf(k) - rowOf(m.to)), Math.abs(colOf(k) - colOf(m.to))) <= 2);
  });
}

export const shogiEngine: GameEngine<ShogiState, ShogiMove> = {
  gameId: "shogi",
  currentPlayer: (s) => s.toMove,
  legalMoves,
  apply: applyMove,
  result: gameResult,
  moveKey: (mv) => `${mv.from}-${mv.to}-${mv.promo ? 1 : 0}-${mv.drop}`,
  ruleIds: moveRuleIds,
  heuristic,
  searchMoves,
};

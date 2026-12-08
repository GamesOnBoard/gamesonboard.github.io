import type { GameEngine, GameResult, PlayerId } from "../../core/game";
import type { Rng } from "../../core/rng";
import type { TaflOptions } from "./options";

/**
 * Tafl on an n x n board (Brandubh 7x7, Tablut 9x9). cell = row * n + col,
 * row 0 at the top. Names: column letter plus row number from 1 at the
 * bottom. Cells: 0 empty, 1 attacker, 2 defender, 3 king. The attackers
 * (seat 0) move first; the defenders (seat 1) own the king.
 */
export interface TaflState {
  options: TaflOptions;
  n: number;
  cells: Array<0 | 1 | 2 | 3>;
  toMove: PlayerId;
  ply: number;
  /** Positions since the last capture, for the repetition draw. */
  keys: string[];
}

export interface TaflMove {
  from: number;
  to: number;
}

export const PLAYER_NAMES = ["Attackers", "Defenders"] as const;
export const ATT = 1;
export const DEF = 2;
export const KING = 3;
export const MAX_PLIES = 200;
const LETTERS = "abcdefghi";
const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]] as const;

export const sizeOf = (o: TaflOptions) => (o.tablut ? 9 : 7);
export const sideOf = (v: number): PlayerId | -1 => (v === ATT ? 0 : v === DEF || v === KING ? 1 : -1);

export function cellName(n: number, cell: number): string {
  return LETTERS[cell % n] + String(n - Math.floor(cell / n));
}

export function parseCell(n: number, name: string): number {
  return (n - Number(name.slice(1))) * n + LETTERS.indexOf(name[0]);
}

export const throne = (n: number) => ((n * n) >> 1);
export const corners = (n: number) => [0, n - 1, n * (n - 1), n * n - 1];
export const isCorner = (n: number, c: number) => corners(n).includes(c);
export const isEdge = (n: number, c: number) => {
  const r = Math.floor(c / n);
  const k = c % n;
  return r === 0 || k === 0 || r === n - 1 || k === n - 1;
};

/** Squares where the king escapes. */
export function isEscape(o: TaflOptions, n: number, c: number): boolean {
  return o.edgeEscape ? isEdge(n, c) : isCorner(n, c);
}

/** Squares only the king may stop on. */
export function isRestricted(o: TaflOptions, n: number, c: number): boolean {
  return c === throne(n) || (!o.edgeEscape && isCorner(n, c));
}

const positionKey = (cells: number[], toMove: PlayerId) => cells.join("") + toMove;

export function initialState(options: TaflOptions): TaflState {
  const n = sizeOf(options);
  const cells = new Array(n * n).fill(0) as TaflState["cells"];
  const at = (r: number, c: number, v: 1 | 2 | 3) => (cells[r * n + c] = v);
  const m = n >> 1;
  if (!options.tablut) {
    // Brandubh: two attackers on each arm of the cross, two defenders around the king.
    for (const k of [0, 1, n - 2, n - 1]) {
      at(k, m, ATT);
      at(m, k, ATT);
    }
    for (const k of [m - 1, m + 1]) {
      at(k, m, DEF);
      at(m, k, DEF);
    }
  } else {
    // Tablut: a T of four attackers on each side, eight defenders in a cross.
    for (const k of [m - 1, m, m + 1]) {
      at(0, k, ATT);
      at(n - 1, k, ATT);
      at(k, 0, ATT);
      at(k, n - 1, ATT);
    }
    at(1, m, ATT);
    at(n - 2, m, ATT);
    at(m, 1, ATT);
    at(m, n - 2, ATT);
    for (const k of [m - 2, m - 1, m + 1, m + 2]) {
      at(k, m, DEF);
      at(m, k, DEF);
    }
  }
  at(m, m, KING);
  return { options, n, cells, toMove: 0, ply: 0, keys: [positionKey(cells, 0)] };
}

/** Build a position from rows written top-down: "a" attacker, "d" defender, "k" king, "." empty. */
export function customState(options: TaflOptions, rows: string[], toMove: PlayerId): TaflState {
  const s = initialState(options);
  s.cells.fill(0);
  rows.forEach((row, r) => [...row].forEach((ch, c) => (s.cells[r * s.n + c] = ch === "a" ? ATT : ch === "d" ? DEF : ch === "k" ? KING : 0)));
  s.toMove = toMove;
  s.keys = [positionKey(s.cells, toMove)];
  return s;
}

function step(n: number, c: number, d: readonly [number, number]): number {
  const r = Math.floor(c / n) + d[0];
  const k = (c % n) + d[1];
  return r < 0 || r >= n || k < 0 || k >= n ? -1 : r * n + k;
}

export function pieceMoves(s: TaflState, from: number): number[] {
  const n = s.n;
  const king = s.cells[from] === KING;
  const out: number[] = [];
  for (const d of DIRS) {
    let c = step(n, from, d);
    while (c >= 0 && s.cells[c] === 0) {
      if (king || !isRestricted(s.options, n, c)) out.push(c);
      c = step(n, c, d);
    }
  }
  return out;
}

export function kingAt(s: TaflState): number {
  return s.cells.indexOf(KING);
}

/** Squares hostile to pieces of `side`: restricted squares, with the throne hostile to defenders only when empty. */
function hostile(s: TaflState, c: number, side: PlayerId): boolean {
  const n = s.n;
  if (!s.options.edgeEscape && isCorner(n, c)) return true;
  if (c === throne(n)) return side === 0 || s.cells[c] === 0;
  return false;
}

/** Enemy pieces (not the king) captured by a piece arriving on `to`. */
export function capturesBy(s: TaflState, to: number, side: PlayerId): number[] {
  const n = s.n;
  const out: number[] = [];
  for (const d of DIRS) {
    const a = step(n, to, d);
    if (a < 0) continue;
    const v = s.cells[a];
    if (v === 0 || v === KING || sideOf(v) === side) continue;
    const b = step(n, a, d);
    if (b < 0) continue;
    const w = s.cells[b];
    if ((w !== 0 && sideOf(w) === side) || (w === 0 && hostile(s, b, (1 - side) as PlayerId))) out.push(a);
  }
  return out;
}

/** Is the king captured, given the cells around him? Called after an attacker moves next to him. */
export function kingCaptured(s: TaflState): boolean {
  const n = s.n;
  const k = kingAt(s);
  if (k < 0) return true;
  const t = throne(n);
  const near = k === t || DIRS.some((d) => step(n, k, d) === t);
  const hostileToKing = (c: number) => c >= 0 && (s.cells[c] === ATT || c === t || (!s.options.edgeEscape && isCorner(n, c)));
  if (s.options.strongKing || near) return DIRS.every((d) => hostileToKing(step(n, k, d)));
  return (
    (hostileToKing(step(n, k, DIRS[0])) && hostileToKing(step(n, k, DIRS[1]))) ||
    (hostileToKing(step(n, k, DIRS[2])) && hostileToKing(step(n, k, DIRS[3])))
  );
}

export function applyMove(s: TaflState, mv: TaflMove): TaflState {
  const cells = s.cells.slice();
  const v = cells[mv.from];
  cells[mv.from] = 0;
  cells[mv.to] = v;
  const side = s.toMove;
  const t: TaflState = { ...s, cells, toMove: (1 - side) as PlayerId, ply: s.ply + 1 };
  for (const c of capturesBy(t, mv.to, side)) cells[c] = 0;
  if (side === 0) {
    const k = kingAt(t);
    const adjacent = DIRS.some((d) => step(s.n, mv.to, d) === k);
    if (adjacent && kingCaptured(t)) cells[k] = 0;
  }
  // A capture can never be undone, so earlier positions cannot come back.
  const key = positionKey(cells, t.toMove);
  const took = cells.some((x, i) => x === 0 && s.cells[i] !== 0 && i !== mv.from);
  t.keys = took ? [key] : [...s.keys, key];
  return t;
}

export function legalMoves(s: TaflState): TaflMove[] {
  if (gameResult(s)) return [];
  return movesFor(s);
}

function movesFor(s: TaflState): TaflMove[] {
  const out: TaflMove[] = [];
  for (let c = 0; c < s.cells.length; c++) {
    if (s.cells[c] === 0 || sideOf(s.cells[c]) !== s.toMove) continue;
    for (const to of pieceMoves(s, c)) out.push({ from: c, to });
  }
  return out;
}

export function gameResult(s: TaflState): GameResult | null {
  const k = kingAt(s);
  if (k < 0) return { winner: 0, ruleId: "king", reason: "the attackers captured the king" };
  if (isEscape(s.options, s.n, k)) return { winner: 1, ruleId: "win", reason: `the king escaped to ${cellName(s.n, k)}` };
  if (movesFor(s).length === 0) {
    const w = (1 - s.toMove) as PlayerId;
    return { winner: w, ruleId: "stuck", reason: `the ${PLAYER_NAMES[s.toMove].toLowerCase()} have no legal move` };
  }
  if (repeated(s)) return { winner: null, ruleId: "limit", reason: "the same position came up three times" };
  if (s.ply >= MAX_PLIES) return { winner: null, ruleId: "limit", reason: "the game hit the length limit" };
  return null;
}

/** The current position has come up three times (same pieces, same side to move). */
export function repeated(s: Pick<TaflState, "keys">): boolean {
  const last = s.keys[s.keys.length - 1];
  let n = 0;
  for (const k of s.keys) if (k === last) n++;
  return n >= 3;
}

export function moveNotation(s: { n: number }, mv: TaflMove): string {
  return `${cellName(s.n, mv.from)}-${cellName(s.n, mv.to)}`;
}

export function moveRuleIds(s: TaflState, mv: TaflMove): string[] {
  const ids = ["move"];
  if (s.ply === 0) ids.unshift("setup");
  const after = applyMove(s, mv);
  const lost = s.cells.filter((v, i) => v !== 0 && after.cells[i] === 0 && i !== mv.from).length;
  if (lost) ids.push(kingAt(after) < 0 ? "king" : "capture");
  if (s.cells[mv.from] === KING && isEscape(s.options, s.n, mv.to)) ids.push("win");
  return ids;
}

/** Escape squares the king can reach in one move. */
export function kingRoutes(s: TaflState): number[] {
  const k = kingAt(s);
  if (k < 0) return [];
  return pieceMoves(s, k).filter((c) => isEscape(s.options, s.n, c));
}

/** Squares the king can move to from which two or more escape squares open up. */
export function forkSquares(s: TaflState): number[] {
  const k = kingAt(s);
  if (k < 0) return [];
  const out: number[] = [];
  for (const x of pieceMoves(s, k)) {
    if (isEscape(s.options, s.n, x)) continue;
    const cells = s.cells.slice();
    cells[k] = 0;
    cells[x] = KING;
    const t = { ...s, cells };
    if (pieceMoves(t, x).filter((c) => isEscape(s.options, s.n, c)).length >= 2) out.push(x);
  }
  return out;
}

/** Corners with an attacker on a square next to them. */
export function guardedCorners(s: TaflState): number {
  const n = s.n;
  return corners(n).filter((c) => DIRS.some((d) => {
    const x = step(n, c, d);
    return x >= 0 && s.cells[x] === ATT;
  })).length;
}

/** Attackers (and hostile squares) next to the king. */
export function kingPressure(s: TaflState): number {
  const k = kingAt(s);
  if (k < 0) return 4;
  return DIRS.filter((d) => {
    const c = step(s.n, k, d);
    return c >= 0 && s.cells[c] === ATT;
  }).length;
}

/** An attacker move that captures the king right now, if there is one. */
export function kingKill(s: TaflState): TaflMove | null {
  const k = kingAt(s);
  if (k < 0) return null;
  const n = s.n;
  for (const d of DIRS) {
    const sq = step(n, k, d);
    if (sq < 0 || s.cells[sq] !== 0 || isRestricted(s.options, n, sq)) continue;
    // Attackers that can slide onto sq.
    for (const e of DIRS) {
      let c = step(n, sq, e);
      while (c >= 0 && s.cells[c] === 0) c = step(n, c, e);
      if (c < 0 || s.cells[c] !== ATT) continue;
      const mv = { from: c, to: sq };
      if (kingAt(applyMove({ ...s, toMove: 0 }, mv)) < 0) return mv;
    }
  }
  return null;
}

/**
 * Rough chance that `player` wins, 0..1, from the defenders' side: open
 * routes for the king, material, and attackers pressing on him. Weights are
 * first guesses.
 */
export function heuristic(s: TaflState, player: PlayerId): number {
  const r = gameResult(s);
  if (r) return r.winner === player ? 1 : r.winner === null ? 0.5 : 0;
  const att = s.cells.filter((v) => v === ATT).length;
  const def = s.cells.filter((v) => v === DEF).length;
  const startAtt = s.options.tablut ? 16 : 8;
  const startDef = s.options.tablut ? 8 : 4;
  const routes = kingRoutes(s).length;
  let z = 1.0 * (def - startDef) * (8 / startAtt) - 0.55 * (att - startAtt) * (8 / startAtt);
  z += 1.1 * Math.min(routes, 2) - 0.45 * kingPressure(s);
  if (routes >= 2 || (routes >= 1 && s.toMove === 1)) z += 4;
  else if (s.toMove === 0 && kingKill(s)) z -= 4;
  else if (forkSquares(s).length) z += s.toMove === 1 ? 3 : 1;
  if (!s.options.edgeEscape) z -= 0.45 * guardedCorners(s);
  // Distance of the king from the nearest escape square, in rows/cols.
  const k = kingAt(s);
  const n = s.n;
  const kr = Math.floor(k / n);
  const kc = k % n;
  const edgeDist = Math.min(kr, kc, n - 1 - kr, n - 1 - kc);
  z -= 0.2 * edgeDist;
  const v = 1 / (1 + Math.exp(-z));
  return player === 1 ? v : 1 - v;
}

/** Playout policy: win at once if possible, else capture half the time, else a random move. */
export function playoutMove(s: TaflState, rng: Rng): TaflMove {
  const moves = legalMoves(s);
  if (s.toMove === 1) {
    const k = kingAt(s);
    const esc = moves.find((m) => m.from === k && isEscape(s.options, s.n, m.to));
    if (esc) return esc;
  } else {
    const kill = kingKill(s);
    if (kill) return kill;
    const routes = kingRoutes(s);
    if (routes.length === 1) {
      // Try to block the single route.
      const k = kingAt(s);
      const block = moves.find((m) => onLine(s.n, k, routes[0], m.to));
      if (block && rng() < 0.8) return block;
    }
  }
  if (rng() < 0.5) {
    const start = Math.floor(rng() * moves.length);
    for (let i = 0; i < moves.length; i++) {
      const m = moves[(start + i) % moves.length];
      if (capturesBy({ ...s, cells: moved(s, m) }, m.to, s.toMove).length) return m;
    }
  }
  return moves[Math.floor(rng() * moves.length)];
}

function moved(s: TaflState, m: TaflMove): TaflState["cells"] {
  const cells = s.cells.slice();
  cells[m.to] = cells[m.from];
  cells[m.from] = 0;
  return cells;
}

/** Is `c` on the straight segment from a to b (exclusive of a, inclusive of b)? */
export function onLine(n: number, a: number, b: number, c: number): boolean {
  const ar = Math.floor(a / n);
  const ac = a % n;
  const br = Math.floor(b / n);
  const bc = b % n;
  const cr = Math.floor(c / n);
  const cc = c % n;
  if (ar === br && cr === ar) return cc !== ac && (cc - ac) * (bc - cc) >= 0;
  if (ac === bc && cc === ac) return cr !== ar && (cr - ar) * (br - cr) >= 0;
  return false;
}

/** When a move wins on the spot, search only that move; otherwise every move. */
export function searchMoves(s: TaflState): TaflMove[] {
  const moves = legalMoves(s);
  if (s.toMove === 1) {
    const k = kingAt(s);
    const esc = moves.find((m) => m.from === k && isEscape(s.options, s.n, m.to));
    if (esc) return [esc];
  } else {
    const kill = kingKill(s);
    if (kill) return [kill];
    // An open route must be blocked at once (or the king taken, handled above).
    const routes = kingRoutes(s);
    if (routes.length) {
      const k = kingAt(s);
      const blocks = moves.filter((m) => routes.some((r) => onLine(s.n, k, r, m.to)));
      if (blocks.length) return blocks;
    }
  }
  return moves;
}

export const taflEngine: GameEngine<TaflState, TaflMove> = {
  gameId: "tafl",
  currentPlayer: (s) => s.toMove,
  legalMoves,
  apply: applyMove,
  result: gameResult,
  moveKey: (mv) => `${mv.from}-${mv.to}`,
  ruleIds: moveRuleIds,
  heuristic,
  playoutMove,
  searchMoves,
};

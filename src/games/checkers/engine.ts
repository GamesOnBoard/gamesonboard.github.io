import type { GameEngine, GameResult, PlayerId } from "../../core/game";
import type { CheckersOptions } from "./options";

/**
 * Board cells: 0 empty, 1 Dark man, 2 Dark king, -1 Light man, -2 Light king.
 * Row 0 is the top of the board. Dark starts at the bottom and moves up;
 * Light starts at the top and moves down. Only dark squares, where
 * (row + col) is odd, are used.
 */
export type Cell = -2 | -1 | 0 | 1 | 2;

export interface CheckersState {
  options: CheckersOptions;
  board: Cell[];
  toMove: PlayerId;
  /** Half-moves played so far. */
  ply: number;
  /** Half-moves in a row with no capture and no man moved. */
  quietPlies: number;
}

export interface CheckersMove {
  from: number;
  /** Squares the piece lands on, in order. The last one is where it ends. */
  path: number[];
  /** Squares of captured pieces, in jump order. Empty for a plain move. */
  captures: number[];
  /** True when a man ends this move on the far row and becomes a king. */
  promotes: boolean;
}

export const PLAYER_NAMES = ["Dark", "Light"] as const;

/** Hard cap so simulated games always end (guess, rarely reached). */
export const MAX_PLIES = 400;

const DIRS: ReadonlyArray<readonly [number, number]> = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];

export function ownerOf(cell: Cell): PlayerId | null {
  if (cell > 0) return 0;
  if (cell < 0) return 1;
  return null;
}

export function isKing(cell: Cell): boolean {
  return cell === 2 || cell === -2;
}

/** Row direction a player's men move in. */
function forward(player: PlayerId): number {
  return player === 0 ? -1 : 1;
}

function kingRow(player: PlayerId, n: number): number {
  return player === 0 ? 0 : n - 1;
}

export function squareName(sq: number, n: number): string {
  const r = Math.floor(sq / n);
  const c = sq % n;
  return "abcdefghij"[c] + String(n - r);
}

export function parseSquare(name: string, n: number): number {
  const c = "abcdefghij".indexOf(name[0]);
  const r = n - Number(name.slice(1));
  if (c < 0 || c >= n || r < 0 || r >= n) throw new Error(`Bad square ${name}`);
  return r * n + c;
}

export function initialState(options: CheckersOptions): CheckersState {
  const n = options.boardSize;
  const rows = n === 8 ? 3 : 4;
  const board: Cell[] = new Array(n * n).fill(0);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if ((r + c) % 2 !== 1) continue;
      if (r < rows) board[r * n + c] = -1;
      else if (r >= n - rows) board[r * n + c] = 1;
    }
  }
  return { options, board, toMove: options.firstPlayer, ply: 0, quietPlies: 0 };
}

/** Build a state from a list of pieces, for tests and puzzles. */
export function customState(
  options: CheckersOptions,
  pieces: Record<string, "d" | "D" | "l" | "L">,
  toMove: PlayerId,
): CheckersState {
  const n = options.boardSize;
  const board: Cell[] = new Array(n * n).fill(0);
  const code = { d: 1, D: 2, l: -1, L: -2 } as const;
  for (const [name, p] of Object.entries(pieces)) board[parseSquare(name, n)] = code[p];
  return { options, board, toMove, ply: 0, quietPlies: 0 };
}

function inside(r: number, c: number, n: number): boolean {
  return r >= 0 && r < n && c >= 0 && c < n;
}

function plainMoves(state: CheckersState, sq: number): CheckersMove[] {
  const { board, options } = state;
  const n = options.boardSize;
  const cell = board[sq];
  const player = ownerOf(cell)!;
  const r0 = Math.floor(sq / n);
  const c0 = sq % n;
  const king = isKing(cell);
  const out: CheckersMove[] = [];
  for (const [dr, dc] of DIRS) {
    if (!king && dr !== forward(player)) continue;
    let r = r0 + dr;
    let c = c0 + dc;
    while (inside(r, c, n) && board[r * n + c] === 0) {
      const to = r * n + c;
      out.push({
        from: sq,
        path: [to],
        captures: [],
        promotes: !king && r === kingRow(player, n),
      });
      if (!(king && options.flyingKings)) break;
      r += dr;
      c += dc;
    }
  }
  return out;
}

/**
 * Every complete capture sequence for the piece on `sq`.
 * Captured pieces stay on the board until the move ends, so they cannot be
 * jumped twice and they block further travel.
 */
function captureMoves(state: CheckersState, sq: number): CheckersMove[] {
  const { options } = state;
  const n = options.boardSize;
  const board = state.board.slice();
  const cell = board[sq];
  const player = ownerOf(cell)!;
  const king = isKing(cell);
  board[sq] = 0; // the moving piece has left its square
  const results: CheckersMove[] = [];
  const captured = new Set<number>();

  const jumps = (at: number): Array<{ over: number; land: number }> => {
    const r0 = Math.floor(at / n);
    const c0 = at % n;
    const found: Array<{ over: number; land: number }> = [];
    for (const [dr, dc] of DIRS) {
      if (!king && !options.menCaptureBackward && dr !== forward(player)) continue;
      const flying = king && options.flyingKings;
      let r = r0 + dr;
      let c = c0 + dc;
      if (flying) {
        while (inside(r, c, n) && board[r * n + c] === 0) {
          r += dr;
          c += dc;
        }
      }
      if (!inside(r, c, n)) continue;
      const over = r * n + c;
      const target = board[over];
      if (ownerOf(target) !== 1 - player || captured.has(over)) continue;
      r += dr;
      c += dc;
      while (inside(r, c, n) && board[r * n + c] === 0) {
        found.push({ over, land: r * n + c });
        if (!flying) break;
        r += dr;
        c += dc;
      }
    }
    return found;
  };

  const path: number[] = [];
  const caps: number[] = [];
  const walk = (at: number) => {
    const next = jumps(at);
    if (next.length === 0) {
      if (caps.length > 0) {
        const endRow = Math.floor(at / n);
        results.push({
          from: sq,
          path: path.slice(),
          captures: caps.slice(),
          promotes: !king && endRow === kingRow(player, n),
        });
      }
      return;
    }
    for (const { over, land } of next) {
      captured.add(over);
      path.push(land);
      caps.push(over);
      walk(land);
      caps.pop();
      path.pop();
      captured.delete(over);
    }
  };
  walk(sq);
  return results;
}

export interface MoveListInfo {
  moves: CheckersMove[];
  /** A capture was available this turn. */
  captureAvailable: boolean;
  /** The mandatory-capture rule removed plain moves from the list. */
  forcedCapture: boolean;
  /** The longest-capture rule removed shorter captures from the list. */
  longestApplied: boolean;
}

export function legalMovesInfo(state: CheckersState): MoveListInfo {
  const { board, options, toMove } = state;
  const captures: CheckersMove[] = [];
  const plain: CheckersMove[] = [];
  for (let sq = 0; sq < board.length; sq++) {
    if (ownerOf(board[sq]) !== toMove) continue;
    captures.push(...captureMoves(state, sq));
    plain.push(...plainMoves(state, sq));
  }
  const captureAvailable = captures.length > 0;
  let caps = captures;
  let longestApplied = false;
  if (options.longestCapture && caps.length > 0) {
    const max = Math.max(...caps.map((m) => m.captures.length));
    const filtered = caps.filter((m) => m.captures.length === max);
    longestApplied = filtered.length < caps.length;
    caps = filtered;
  }
  if (options.mandatoryCapture && captureAvailable) {
    return { moves: caps, captureAvailable, forcedCapture: plain.length > 0, longestApplied };
  }
  return { moves: [...caps, ...plain], captureAvailable, forcedCapture: false, longestApplied };
}

export function applyMove(state: CheckersState, move: CheckersMove): CheckersState {
  const board = state.board.slice();
  const piece = board[move.from];
  board[move.from] = 0;
  for (const c of move.captures) board[c] = 0;
  const to = move.path[move.path.length - 1];
  board[to] = move.promotes ? ((piece > 0 ? 2 : -2) as Cell) : piece;
  const progress = move.captures.length > 0 || !isKing(piece);
  return {
    options: state.options,
    board,
    toMove: (1 - state.toMove) as PlayerId,
    ply: state.ply + 1,
    quietPlies: progress ? 0 : state.quietPlies + 1,
  };
}

export function countPieces(state: CheckersState, player: PlayerId): { men: number; kings: number } {
  let men = 0;
  let kings = 0;
  for (const cell of state.board) {
    if (ownerOf(cell) !== player) continue;
    if (isKing(cell)) kings++;
    else men++;
  }
  return { men, kings };
}

export function gameResult(state: CheckersState): GameResult | null {
  const mover = state.toMove;
  const name = PLAYER_NAMES[mover];
  if (legalMovesInfo(state).moves.length === 0) {
    const left = countPieces(state, mover);
    const none = left.men + left.kings === 0;
    return {
      winner: (1 - mover) as PlayerId,
      ruleId: "win.no-moves",
      reason: none ? `${name} has no pieces left` : `${name} is blocked and cannot move`,
    };
  }
  if (state.quietPlies >= state.options.drawAfterQuietPlies) {
    return {
      winner: null,
      ruleId: "draw.quiet-moves",
      reason: `${state.options.drawAfterQuietPlies / 2} moves each with no capture and no man moved`,
    };
  }
  if (state.ply >= MAX_PLIES) {
    return { winner: null, ruleId: "limit", reason: `the game reached ${MAX_PLIES / 2} moves each, our length limit` };
  }
  return null;
}

/** Rule ids a move relies on, keyed into rules-text. */
export function moveRuleIds(state: CheckersState, move: CheckersMove, info?: MoveListInfo): string[] {
  const piece = state.board[move.from];
  const king = isKing(piece);
  const ids: string[] = [];
  if (move.captures.length === 0) {
    ids.push(king ? "move.king" : "move.man");
  } else {
    ids.push(king ? "capture.king" : "capture.man");
    if (move.captures.length > 1) ids.push("capture.multi");
    const i = info ?? legalMovesInfo(state);
    if (i.forcedCapture) ids.push("capture.mandatory");
    if (i.longestApplied) ids.push("capture.longest");
  }
  if (move.promotes) ids.push("promotion");
  return ids;
}

export function moveNotation(move: CheckersMove, n: number): string {
  const sep = move.captures.length > 0 ? "x" : "-";
  return [move.from, ...move.path].map((s) => squareName(s, n)).join(sep);
}

/** Material estimate turned into a 0..1 win chance (weights are guesses). */
export function materialHeuristic(state: CheckersState, player: PlayerId): number {
  const me = countPieces(state, player);
  const them = countPieces(state, (1 - player) as PlayerId);
  const diff = me.men + 1.5 * me.kings - (them.men + 1.5 * them.kings);
  return 1 / (1 + Math.exp(-0.9 * diff));
}

/**
 * Position estimate for search: material first, then the standard positional
 * ideas of draughts play. Men count more as they advance, men on the back row
 * guard against enemy kings, the centre is worth more than the edge, and a
 * side that is ahead gains by trading down (the same lead counts for more with
 * fewer pieces left). Units are men; kings count more on the long board,
 * where they fly. Returns a win chance for `player`, 0..1.
 */
export function positionalHeuristic(state: CheckersState, player: PlayerId): number {
  const n = state.options.boardSize;
  const kingValue = state.options.flyingKings ? 3 : 1.5;
  const b = state.board;
  let mine = 0;
  let theirs = 0;
  for (let sq = 0; sq < b.length; sq++) {
    const cell = b[sq];
    if (cell === 0) continue;
    const owner = ownerOf(cell)!;
    const r = Math.floor(sq / n);
    const c = sq % n;
    const sign = owner === player ? 1 : -1;
    let v: number;
    if (isKing(cell)) {
      v = kingValue + 0.04 * (n / 2 - Math.max(Math.abs(r - (n - 1) / 2), Math.abs(c - (n - 1) / 2)));
    } else {
      const advanced = owner === 0 ? n - 1 - r : r;
      v = 1 + 0.025 * advanced + (c > 1 && c < n - 2 ? 0.03 : 0);
      // A man on its own back row keeps enemy men from crowning there.
      if (advanced === 0) v += 0.06;
    }
    if (sign > 0) mine += v;
    else theirs += v;
  }
  const total = mine + theirs;
  const start = n === 8 ? 24 : 40;
  // Trading down while ahead: the lead counts for more as the board empties.
  const diff = (mine - theirs) * (1 + (0.6 * Math.max(0, start - total)) / start);
  return 1 / (1 + Math.exp(-0.9 * diff));
}

export const checkersEngine: GameEngine<CheckersState, CheckersMove> = {
  gameId: "checkers",
  currentPlayer: (s) => s.toMove,
  legalMoves: (s) =>
    s.quietPlies >= s.options.drawAfterQuietPlies || s.ply >= MAX_PLIES ? [] : legalMovesInfo(s).moves,
  apply: applyMove,
  result: gameResult,
  moveKey: (m) => [m.from, ...m.path].join(">") + "/" + m.captures.join(","),
  ruleIds: (s, m) => moveRuleIds(s, m),
  heuristic: positionalHeuristic,
};

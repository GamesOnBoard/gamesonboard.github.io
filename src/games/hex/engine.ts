import type { GameEngine, GameResult, PlayerId } from "../../core/game";
import type { HexOptions } from "./options";

/**
 * Hex on an n x n rhombus. cell = row * n + col, row 0 at the top, col 0 at
 * the left. Names: column letter plus row number from 1 at the top (a1 is the
 * top-left corner). Cells: 0 empty, 1 Red, 2 Blue. Red goes first and joins
 * the top and bottom edges; Blue joins the left and right edges.
 */
export interface HexState {
  options: HexOptions;
  n: number;
  cells: Array<0 | 1 | 2>;
  toMove: PlayerId;
  ply: number;
  /** True once Blue has used the swap. */
  swapped: boolean;
}

/** Place a stone, or (swap) take over Red's first stone. */
export interface HexMove {
  cell: number;
  swap: boolean;
}

export const PLAYER_NAMES = ["Red", "Blue"] as const;
export const mark = (p: PlayerId): 1 | 2 => (p === 0 ? 1 : 2);
const LETTERS = "abcdefghijk";

export const sizeOf = (o: HexOptions) => (o.small ? 9 : 11);

export function cellName(n: number, cell: number): string {
  return LETTERS[cell % n] + String(Math.floor(cell / n) + 1);
}

export function parseCell(n: number, name: string): number {
  return (Number(name.slice(1)) - 1) * n + LETTERS.indexOf(name[0]);
}

export function initialState(options: HexOptions): HexState {
  const n = sizeOf(options);
  return { options, n, cells: new Array(n * n).fill(0), toMove: 0, ply: 0, swapped: false };
}

/** Build a position from rows written top-down, "r" Red, "b" Blue, "." empty. */
export function customState(options: HexOptions, rows: string[], toMove: PlayerId): HexState {
  const s = initialState(options);
  rows.forEach((row, r) => [...row].forEach((ch, c) => (s.cells[r * s.n + c] = ch === "r" ? 1 : ch === "b" ? 2 : 0)));
  s.toMove = toMove;
  s.ply = s.cells.filter((x) => x).length + 1; // past the swap turn
  return s;
}

const NEIGHBOR_CACHE = new Map<number, number[][]>();
/** The six neighbours of every cell. */
export function neighbors(n: number): number[][] {
  if (!NEIGHBOR_CACHE.has(n)) {
    const out: number[][] = [];
    const d = [[-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0]];
    for (let r = 0; r < n; r++)
      for (let c = 0; c < n; c++) {
        const list: number[] = [];
        for (const [dr, dc] of d) {
          const rr = r + dr;
          const cc = c + dc;
          if (rr >= 0 && rr < n && cc >= 0 && cc < n) list.push(rr * n + cc);
        }
        out.push(list);
      }
    NEIGHBOR_CACHE.set(n, out);
  }
  return NEIGHBOR_CACHE.get(n)!;
}

/** Bridge partners: cells two steps away that share exactly two common neighbours. */
const BRIDGE_CACHE = new Map<number, Array<Array<{ to: number; via: [number, number] }>>>();
export function bridges(n: number): Array<Array<{ to: number; via: [number, number] }>> {
  if (!BRIDGE_CACHE.has(n)) {
    const nb = neighbors(n);
    const out = nb.map((list, a) => {
      const res: Array<{ to: number; via: [number, number] }> = [];
      const d = [[-2, 1], [-1, 2], [1, 1], [2, -1], [1, -2], [-1, -1]];
      const r = Math.floor(a / n);
      const c = a % n;
      for (const [dr, dc] of d) {
        const rr = r + dr;
        const cc = c + dc;
        if (rr < 0 || rr >= n || cc < 0 || cc >= n) continue;
        const b = rr * n + cc;
        const common = list.filter((x) => nb[b].includes(x));
        if (common.length === 2) res.push({ to: b, via: [common[0], common[1]] });
      }
      return res;
    });
    BRIDGE_CACHE.set(n, out);
  }
  return BRIDGE_CACHE.get(n)!;
}

/** Is cell on the given player's first or second edge? */
function onEdge(n: number, cell: number, player: PlayerId, which: 0 | 1): boolean {
  const r = Math.floor(cell / n);
  const c = cell % n;
  if (player === 0) return which === 0 ? r === 0 : r === n - 1;
  return which === 0 ? c === 0 : c === n - 1;
}

/** Cells of the player's winning chain, or null if not connected. */
export function winningChain(s: Pick<HexState, "n" | "cells">, player: PlayerId): number[] | null {
  const n = s.n;
  const m = mark(player);
  const nb = neighbors(n);
  const seen = new Int32Array(n * n).fill(-1);
  const queue: number[] = [];
  for (let cell = 0; cell < n * n; cell++)
    if (s.cells[cell] === m && onEdge(n, cell, player, 0)) {
      seen[cell] = cell;
      queue.push(cell);
    }
  for (let i = 0; i < queue.length; i++) {
    const a = queue[i];
    if (onEdge(n, a, player, 1)) {
      // Walk back to an edge-0 start for the chain.
      const chain = [a];
      let x = a;
      while (seen[x] !== x) {
        x = seen[x];
        chain.push(x);
      }
      return chain;
    }
    for (const b of nb[a])
      if (seen[b] < 0 && s.cells[b] === m) {
        seen[b] = a;
        queue.push(b);
      }
  }
  return null;
}

/**
 * Fewest empty cells the player still needs to fill to connect, plus, per
 * cell, whether it lies on some shortest connection (for both directions).
 * Own stones cost 0, empty cells 1, enemy stones block.
 */
export function distances(s: Pick<HexState, "n" | "cells">, player: PlayerId): { dist: number; from: Int32Array; to: Int32Array } {
  const n = s.n;
  const m = mark(player);
  const nb = neighbors(n);
  const INF = 1 << 20;
  const run = (which: 0 | 1) => {
    const d = new Int32Array(n * n).fill(INF);
    const dq: number[] = new Array(n * n * 4);
    let head = n * n * 2;
    let tail = head;
    for (let cell = 0; cell < n * n; cell++) {
      if (!onEdge(n, cell, player, which) || (s.cells[cell] !== 0 && s.cells[cell] !== m)) continue;
      const cost = s.cells[cell] === m ? 0 : 1;
      if (cost < d[cell]) {
        d[cell] = cost;
        if (cost === 0) dq[--head] = cell;
        else dq[tail++] = cell;
      }
    }
    while (head < tail) {
      const a = dq[head++];
      for (const b of nb[a]) {
        const v = s.cells[b];
        if (v !== 0 && v !== m) continue;
        const cost = v === m ? 0 : 1;
        if (d[a] + cost < d[b]) {
          d[b] = d[a] + cost;
          if (cost === 0) dq[--head] = b;
          else dq[tail++] = b;
        }
      }
    }
    return d;
  };
  const from = run(0);
  const to = run(1);
  let dist = INF;
  for (let cell = 0; cell < n * n; cell++) if (onEdge(n, cell, player, 1)) dist = Math.min(dist, from[cell]);
  return { dist, from, to };
}

/** Empty cells that lie on one of the player's shortest connections. */
export function keyCells(s: Pick<HexState, "n" | "cells">, player: PlayerId): number[] {
  const { dist, from, to } = distances(s, player);
  if (dist >= 1 << 20) return [];
  const out: number[] = [];
  for (let cell = 0; cell < s.n * s.n; cell++) if (s.cells[cell] === 0 && from[cell] + to[cell] - 1 === dist) out.push(cell);
  return out;
}

export function applyMove(s: HexState, mv: HexMove): HexState {
  const cells = s.cells.slice();
  if (mv.swap) {
    const red = cells.indexOf(1);
    cells[red] = 0;
    const r = Math.floor(red / s.n);
    const c = red % s.n;
    cells[c * s.n + r] = 2;
    return { ...s, cells, toMove: 0, ply: s.ply + 1, swapped: true };
  }
  cells[mv.cell] = mark(s.toMove);
  return { ...s, cells, toMove: (1 - s.toMove) as PlayerId, ply: s.ply + 1 };
}

/** The swap cell a swap would create from Red's first stone. */
export function swapTarget(s: HexState): number {
  const red = s.cells.indexOf(1);
  return (red % s.n) * s.n + Math.floor(red / s.n);
}

export function canSwap(s: HexState): boolean {
  return s.options.swap && s.ply === 1 && s.toMove === 1;
}

export function gameResult(s: HexState): GameResult | null {
  // Hex has no draws: the board cannot fill without someone connecting.
  for (const p of [0, 1] as PlayerId[])
    if (winningChain(s, p)) return { winner: p, ruleId: "win", reason: `${PLAYER_NAMES[p]} joined ${p === 0 ? "top and bottom" : "left and right"}` };
  return null;
}

export function legalMoves(s: HexState): HexMove[] {
  if (gameResult(s)) return [];
  const out: HexMove[] = [];
  for (let cell = 0; cell < s.cells.length; cell++) if (s.cells[cell] === 0) out.push({ cell, swap: false });
  if (canSwap(s)) out.push({ cell: swapTarget(s), swap: true });
  return out;
}

export function moveNotation(s: { n: number }, mv: HexMove): string {
  return mv.swap ? "swap" : cellName(s.n, mv.cell);
}

export function moveRuleIds(s: HexState, mv: HexMove): string[] {
  if (mv.swap) return ["swap"];
  const ids = ["place"];
  if (s.ply === 0) ids.unshift("setup");
  return ids;
}

/**
 * Rough chance that `player` wins, 0..1, from the two-distance potentials
 * (see `potential`). Weights are first guesses.
 */
export function heuristic(s: HexState, player: PlayerId): number {
  const foe = (1 - player) as PlayerId;
  if (winningChain(s, player)) return 1;
  if (winningChain(s, foe)) return 0;
  const a = potential(s, player);
  const b = potential(s, foe);
  const tempo = s.toMove === player ? 1 : -1;
  const z = b.pot - a.pot + 0.5 * tempo + 0.08 * (a.count - b.count);
  return 1 / (1 + Math.exp(-0.5 * z));
}

/**
 * Red's first-move shortlist under the swap rule: cells on or next to the
 * edge. A central opening is so strong that Blue just takes it (our bots lost
 * every such game as Red), so Red offers a modest stone instead, as players do.
 */
export function fairOpenings(n: number): number[] {
  const out: number[] = [];
  for (let cell = 0; cell < n * n; cell++) {
    const r = Math.floor(cell / n);
    const c = cell % n;
    if (Math.min(r, c, n - 1 - r, n - 1 - c) <= 1) out.push(cell);
  }
  return out;
}

/**
 * Shortlist for the search: cells on either side's shortest connection,
 * best first (cells that matter to both sides lead), plus the swap.
 */
export function searchMoves(s: HexState, limit = 18): HexMove[] {
  const n = s.n;
  if (s.ply === 0 && s.options.swap) return fairOpenings(n).map((cell) => ({ cell, swap: false }));
  const red = distances(s, 0);
  const blue = distances(s, 1);
  const centre = (n - 1) / 2;
  const scored: Array<{ cell: number; score: number }> = [];
  for (let cell = 0; cell < n * n; cell++) {
    if (s.cells[cell] !== 0) continue;
    const slackR = red.from[cell] + red.to[cell] - 1 - red.dist;
    const slackB = blue.from[cell] + blue.to[cell] - 1 - blue.dist;
    const r = Math.floor(cell / n);
    const c = cell % n;
    const off = Math.abs(r - centre) + Math.abs(c - centre) + Math.abs(r + c - 2 * centre);
    scored.push({ cell, score: Math.min(slackR, 6) + Math.min(slackB, 6) + 0.04 * off });
  }
  scored.sort((a, b) => a.score - b.score || a.cell - b.cell);
  const out: HexMove[] = scored.slice(0, limit).map((x) => ({ cell: x.cell, swap: false }));
  if (canSwap(s)) out.push({ cell: swapTarget(s), swap: true });
  return out.length ? out : legalMoves(s);
}

export const hexEngine: GameEngine<HexState, HexMove> = {
  gameId: "hex",
  currentPlayer: (s) => s.toMove,
  legalMoves,
  apply: applyMove,
  result: gameResult,
  moveKey: (mv) => (mv.swap ? "swap" : `c${mv.cell}`),
  ruleIds: moveRuleIds,
  heuristic,
  searchMoves,
};

/**
 * Two-distance potential (an idea from Hex research): a cell is only as
 * close to an edge as its second-best route, since the opponent can always
 * cut the best one. Own stone groups are merged with the empty cells they
 * touch. Returns the lowest sum of both edges' two-distances, and how many
 * cells reach it. Smaller is better for the player.
 */
export function potential(s: Pick<HexState, "n" | "cells">, player: PlayerId): { pot: number; count: number } {
  const n = s.n;
  const N = n * n;
  const m = mark(player);
  const nb = neighbors(n);
  const BIG = 1000;
  // Effective neighbours of each empty cell through own groups, and edge contact.
  const eff: number[][] = new Array(N);
  const touch: Array<[boolean, boolean]> = new Array(N);
  for (let c = 0; c < N; c++) {
    if (s.cells[c] !== 0) continue;
    const set = new Set<number>();
    const t: [boolean, boolean] = [onEdge(n, c, player, 0), onEdge(n, c, player, 1)];
    const seen = new Set<number>();
    const stack: number[] = [];
    for (const x of nb[c]) {
      if (s.cells[x] === 0) set.add(x);
      else if (s.cells[x] === m && !seen.has(x)) {
        seen.add(x);
        stack.push(x);
      }
    }
    while (stack.length) {
      const g = stack.pop()!;
      if (onEdge(n, g, player, 0)) t[0] = true;
      if (onEdge(n, g, player, 1)) t[1] = true;
      for (const y of nb[g]) {
        if (s.cells[y] === 0 && y !== c) set.add(y);
        else if (s.cells[y] === m && !seen.has(y)) {
          seen.add(y);
          stack.push(y);
        }
      }
    }
    eff[c] = [...set];
    touch[c] = t;
  }
  const run = (which: 0 | 1) => {
    const d = new Int32Array(N).fill(BIG);
    for (let c = 0; c < N; c++) if (s.cells[c] === 0 && touch[c][which]) d[c] = 1;
    for (let changed = true; changed; ) {
      changed = false;
      for (let c = 0; c < N; c++) {
        if (s.cells[c] !== 0 || touch[c][which]) continue;
        let a = BIG;
        let b = BIG;
        for (const x of eff[c]) {
          const v = d[x];
          if (v < a) {
            b = a;
            a = v;
          } else if (v < b) b = v;
        }
        const nd = b + 1;
        if (nd < d[c]) {
          d[c] = nd;
          changed = true;
        }
      }
    }
    return d;
  };
  const d0 = run(0);
  const d1 = run(1);
  let pot = BIG;
  let count = 0;
  for (let c = 0; c < N; c++) {
    if (s.cells[c] !== 0) continue;
    const v = d0[c] + d1[c];
    if (v < pot) {
      pot = v;
      count = 1;
    } else if (v === pot) count++;
  }
  return { pot, count };
}

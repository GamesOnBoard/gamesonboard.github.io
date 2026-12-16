import type { BotLevel, SearchResult } from "../../bots/mcts";
import type { Rng } from "../../core/rng";
import type { PlayerId } from "../../core/game";
import { applyMove, bridges, canSwap, distances, fairOpenings, neighbors, swapTarget, winningChain, type HexMove, type HexState } from "./engine";

/**
 * Monte Carlo tree search for Hex in the style of the strong research
 * programs (MoHex), written for this site:
 * - playouts fill the whole board at random, except that a player whose
 *   bridge (two stones with two shared empty neighbours) or edge template is
 *   intruded on answers by taking the other cell. A full Hex board always
 *   has exactly one winner, so every playout ends with a clear result;
 * - RAVE ("all moves as first"): a cell that a player occupied anywhere in a
 *   won playout gets credit, which makes the tree learn fast;
 * - near the root, cells on either side's shortest connection get a head
 *   start (prior), so the search spends its time on the cells that matter.
 * The swap rule is handled exactly: Red's opening is judged by what it is
 * worth after Blue's best swap decision, and Blue compares swapping with
 * every normal move.
 */
export interface HexLevel extends BotLevel {
  /** Playouts per move. */
  nodes: number;
  /** Random noise added to each root move's rate, so weaker bots err. */
  noise: number;
}

export const HEX_BOT_LEVELS: Record<string, HexLevel> = {
  beginner: { id: "beginner", name: "Beginner bot", iterations: 0, playoutDepth: 0, nodes: 1000, noise: 0.06 },
  club: { id: "club", name: "Club bot", iterations: 0, playoutDepth: 0, nodes: 10000, noise: 0.01 },
  expert: { id: "expert", name: "Expert bot", iterations: 0, playoutDepth: 0, nodes: 120000, noise: 0 },
};

const RAVE_K = 600;
const PRIOR_N = 12;

interface Node {
  moves: Int16Array;
  /** Colour (1 Red, 2 Blue) that makes this node's moves. */
  mover: number;
  n: Float64Array;
  w: Float64Array;
  rn: Float64Array;
  rw: Float64Array;
  kids: Array<Node | null>;
  visits: number;
}

interface Tables {
  n: number;
  nb: number[][];
  /** For each cell: [stone a, stone b, other carrier] of bridges it carries. */
  carry: Int16Array[];
  /** For each cell: edge templates it carries, as [colour, stone, other carrier]. */
  edge: Int16Array[];
}

const TABLES = new Map<number, Tables>();
function tables(n: number): Tables {
  const got = TABLES.get(n);
  if (got) return got;
  const nb = neighbors(n);
  const br = bridges(n);
  const carryL: number[][] = Array.from({ length: n * n }, () => []);
  br.forEach((list, a) => {
    for (const { to, via } of list) {
      if (to < a) continue;
      carryL[via[0]].push(a, to, via[1]);
      carryL[via[1]].push(a, to, via[0]);
    }
  });
  const edgeL: number[][] = Array.from({ length: n * n }, () => []);
  for (let s = 0; s < n * n; s++) {
    const r = Math.floor(s / n);
    const c = s % n;
    // Red's edges are rows 0 and n-1, Blue's are columns 0 and n-1. A stone one row in keeps two edge cells.
    const sets: Array<[number, number[]]> = [];
    if (r === 1) sets.push([1, nb[s].filter((x) => Math.floor(x / n) === 0)]);
    if (r === n - 2) sets.push([1, nb[s].filter((x) => Math.floor(x / n) === n - 1)]);
    if (c === 1) sets.push([2, nb[s].filter((x) => x % n === 0)]);
    if (c === n - 2) sets.push([2, nb[s].filter((x) => x % n === n - 1)]);
    for (const [col, cells] of sets) {
      if (cells.length !== 2) continue;
      edgeL[cells[0]].push(col, s, cells[1]);
      edgeL[cells[1]].push(col, s, cells[0]);
    }
  }
  const t: Tables = { n, nb, carry: carryL.map((l) => Int16Array.from(l)), edge: edgeL.map((l) => Int16Array.from(l)) };
  TABLES.set(n, t);
  return t;
}

/** Red (1) wins a full board iff it joins top and bottom. */
function redWinsFull(cells: Int8Array, t: Tables, stack: Int16Array, seen: Uint8Array): boolean {
  const n = t.n;
  seen.fill(0);
  let sp = 0;
  for (let c = 0; c < n; c++)
    if (cells[c] === 1) {
      seen[c] = 1;
      stack[sp++] = c;
    }
  while (sp > 0) {
    const x = stack[--sp];
    if (x >= n * (n - 1)) return true;
    for (const y of t.nb[x])
      if (!seen[y] && cells[y] === 1) {
        seen[y] = 1;
        stack[sp++] = y;
      }
  }
  return false;
}

/** Cells where `colour` wins at once. */
function winsNow(s: HexState, player: PlayerId): number[] {
  const out: number[] = [];
  const m = player === 0 ? 1 : 2;
  for (let c = 0; c < s.cells.length; c++) {
    if (s.cells[c] !== 0) continue;
    const cells = s.cells.slice();
    cells[c] = m as 1 | 2;
    if (winningChain({ n: s.n, cells }, player)) out.push(c);
  }
  return out;
}

/** Prior win rates near the root: cells on short connections for either side lead. */
function priors(cells: Int8Array, n: number, moves: Int16Array): Float64Array {
  const s = { n, cells: Array.from(cells) as Array<0 | 1 | 2> };
  const red = distances(s, 0);
  const blue = distances(s, 1);
  const out = new Float64Array(moves.length);
  moves.forEach((cell, i) => {
    const slackR = red.from[cell] + red.to[cell] - 1 - red.dist;
    const slackB = blue.from[cell] + blue.to[cell] - 1 - blue.dist;
    const slack = Math.min(slackR, slackB) + 0.5 * Math.min(Math.max(slackR, slackB), 4);
    out[i] = slack <= 0 ? 0.62 : slack <= 1 ? 0.56 : slack <= 2 ? 0.5 : 0.42;
  });
  return out;
}

function newNode(cells: Int8Array, mover: number, n: number, depth: number, only?: number[]): Node {
  const list: number[] = [];
  if (only) list.push(...only);
  else for (let c = 0; c < cells.length; c++) if (cells[c] === 0) list.push(c);
  const moves = Int16Array.from(list);
  const k = moves.length;
  const node: Node = { moves, mover, n: new Float64Array(k), w: new Float64Array(k), rn: new Float64Array(k), rw: new Float64Array(k), kids: new Array(k).fill(null), visits: 0 };
  if (depth <= 2 && k > 1) {
    const pr = priors(cells, n, moves);
    for (let i = 0; i < k; i++) {
      node.n[i] = PRIOR_N;
      node.w[i] = PRIOR_N * pr[i];
    }
  }
  return node;
}

function select(node: Node): number {
  let best = 0;
  let bestV = -Infinity;
  for (let i = 0; i < node.moves.length; i++) {
    const n = node.n[i];
    const q = n > 0 ? node.w[i] / n : 0.5;
    const rn = node.rn[i];
    const rq = rn > 0 ? node.rw[i] / rn : 0.5;
    const beta = rn / (rn + n + (rn * n) / RAVE_K + 1e-9);
    // A small exploration term keeps every move tried now and then.
    const v = (1 - beta) * q + beta * rq + 0.05 * Math.sqrt(Math.log(node.visits + 1) / (n + 1));
    if (v > bestV) {
      bestV = v;
      best = i;
    }
  }
  return best;
}

/** Plain MCTS-RAVE from `start` (the side to move is `mover`), restricted to `only` at the root if given. */
function run(start: HexState, playouts: number, rng: Rng, only?: number[]): Node {
  const n = start.n;
  const N = n * n;
  const t = tables(n);
  const base = Int8Array.from(start.cells);
  const rootMover = start.toMove === 0 ? 1 : 2;
  const root = newNode(base, rootMover, n, 0, only);
  const cells = new Int8Array(N);
  const empty = new Int16Array(N);
  const pos = new Int16Array(N);
  const stack = new Int16Array(N);
  const seen = new Uint8Array(N);
  const path: Array<{ node: Node; i: number }> = [];
  for (let it = 0; it < playouts; it++) {
    cells.set(base);
    path.length = 0;
    let node = root;
    let mover = rootMover;
    let depth = 0;
    // Selection and expansion.
    for (;;) {
      const i = select(node);
      path.push({ node, i });
      const cell = node.moves[i];
      cells[cell] = mover;
      mover = 3 - mover;
      depth++;
      if (node.n[i] - (depth <= 3 ? PRIOR_N : 0) < 1 || node.moves.length <= 1) break;
      let kid = node.kids[i];
      if (!kid) {
        kid = newNode(cells, mover, n, depth);
        node.kids[i] = kid;
      }
      if (kid.moves.length === 0) break;
      node = kid;
    }
    // Playout: fill the rest, saving bridges and edge templates.
    let k = 0;
    for (let c = 0; c < N; c++)
      if (cells[c] === 0) {
        pos[c] = k;
        empty[k++] = c;
      }
    let last = path[path.length - 1].node.moves[path[path.length - 1].i];
    while (k > 0) {
      let cell = -1;
      // Reply to an intrusion into one of our bridges or edge templates.
      const car = t.carry[last];
      for (let j = 0; j < car.length && cell < 0; j += 3) {
        if (cells[car[j]] === mover && cells[car[j + 1]] === mover && cells[car[j + 2]] === 0) cell = car[j + 2];
      }
      const ed = t.edge[last];
      for (let j = 0; j < ed.length && cell < 0; j += 3) {
        if (ed[j] === mover && cells[ed[j + 1]] === mover && cells[ed[j + 2]] === 0) cell = ed[j + 2];
      }
      if (cell < 0) cell = empty[Math.floor(rng() * k)];
      // Remove from the empty list.
      const p = pos[cell];
      const lastCell = empty[k - 1];
      empty[p] = lastCell;
      pos[lastCell] = p;
      k--;
      cells[cell] = mover;
      mover = 3 - mover;
      last = cell;
    }
    const redWon = redWinsFull(cells, t, stack, seen);
    // Back up the result, with RAVE credit for every cell the mover ended up owning.
    for (const { node: nd, i } of path) {
      const won = (nd.mover === 1) === redWon ? 1 : 0;
      nd.visits++;
      nd.n[i]++;
      nd.w[i] += won;
      for (let j = 0; j < nd.moves.length; j++) {
        if (cells[nd.moves[j]] === nd.mover) {
          nd.rn[j]++;
          nd.rw[j] += won;
        }
      }
    }
  }
  return root;
}

function report(node: Node, depthPrior: boolean): Array<{ cell: number; visits: number; rate: number }> {
  const out: Array<{ cell: number; visits: number; rate: number }> = [];
  for (let i = 0; i < node.moves.length; i++) {
    const pn = depthPrior ? PRIOR_N : 0;
    const v = node.n[i] - pn;
    const rate = node.n[i] > 0 ? node.w[i] / node.n[i] : 0.5;
    out.push({ cell: node.moves[i], visits: Math.max(0, Math.round(v)), rate });
  }
  return out.sort((a, b) => b.visits - a.visits || b.rate - a.rate);
}

export function hexSearch(state: HexState, level: HexLevel, rng: Rng): SearchResult<HexMove> {
  const me = state.toMove;
  const foe = (1 - me) as PlayerId;
  const asResult = (list: Array<{ move: HexMove; visits: number; rate: number }>, iterations: number): SearchResult<HexMove> => {
    // Only moves the search looked at properly may be picked by a noisy bot.
    const top = Math.max(...list.map((x) => x.visits));
    const scored = list.map((x) => ({ ...x, k: x.visits >= top / 8 ? x.rate + (rng() - 0.5) * 2 * level.noise + x.visits * 1e-9 : -1 }));
    // Experts play the most-visited move (the usual MCTS choice); noisy bots pick by a jittered rate.
    if (level.noise > 0) scored.sort((a, b) => b.k - a.k);
    const [chosen, ...rest] = scored;
    rest.sort((a, b) => b.visits - a.visits || b.rate - a.rate);
    return { move: chosen.move, candidates: [chosen, ...rest].map((x) => ({ move: x.move, visits: x.visits, winRate: x.rate })), iterations };
  };

  // Win at once, or stop the opponent's one-move win.
  const mine = winsNow(state, me);
  if (mine.length) return asResult([{ move: { cell: mine[0], swap: false }, visits: 1, rate: 1 }], 1);
  const theirs = winsNow({ ...state, toMove: foe }, foe);
  if (theirs.length === 1) {
    const root = run(state, Math.min(level.nodes, 2000), rng, theirs);
    return asResult(report(root, true).map((x) => ({ move: { cell: x.cell, swap: false }, visits: x.visits, rate: x.rate })), root.visits);
  }

  if (state.ply === 0 && state.options.swap) {
    // Red's opening under the swap rule: Blue will swap any stone worth more than half, so the opening is worth min(v, 1 - v).
    const root = run(state, level.nodes, rng, fairOpenings(state.n));
    const list = report(root, true).map((x) => ({ move: { cell: x.cell, swap: false }, visits: x.visits, rate: Math.min(x.rate, 1 - x.rate) }));
    // Only moves with a fair sample count.
    const sampled = list.filter((x) => x.visits >= Math.max(10, list[0].visits / 20));
    sampled.sort((a, b) => b.rate - a.rate);
    const best = sampled.length ? sampled : list;
    return asResult(level.noise > 0 ? best : [best[0], ...best.slice(1).sort((a, b) => b.visits - a.visits)], root.visits);
  }

  if (canSwap(state)) {
    const half = Math.floor(level.nodes / 2);
    const normal = run(state, half, rng);
    const swapped = applyMove(state, { cell: swapTarget(state), swap: true });
    const other = run(swapped, half, rng);
    const redBest = report(other, true)[0];
    const swapRate = 1 - redBest.rate;
    const list = report(normal, true).map((x) => ({ move: { cell: x.cell, swap: false }, visits: x.visits, rate: x.rate }));
    const swapEntry = { move: { cell: swapTarget(state), swap: true }, visits: other.visits, rate: swapRate };
    // Swap when it is worth more than the best normal move.
    const all = swapRate > list[0].rate ? [swapEntry, ...list] : [list[0], swapEntry, ...list.slice(1)];
    return asResult(all, normal.visits + other.visits);
  }

  const root = run(state, level.nodes, rng);
  const list = report(root, true).map((x) => ({ move: { cell: x.cell, swap: false }, visits: x.visits, rate: x.rate }));
  return asResult(list, root.visits);
}

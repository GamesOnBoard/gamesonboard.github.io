import type { BotLevel, SearchResult } from "../../bots/mcts";
import type { Rng } from "../../core/rng";
import { boxesOfLine, boxSides, type DotsMove, type DotsState } from "./engine";

/**
 * A Dots and Boxes player written for this site, in two parts.
 *
 * Endgame solver: once few lines are left it searches every line to the end
 * (alpha-beta on the net box count, with a transposition table) and so plays
 * the rest of the game perfectly. Two standard simplifications keep it fast:
 * a box that can be taken without opening anything new is simply taken, and
 * when a chain is being eaten the only real choice is at its end: take the
 * last two boxes, or leave them (a "double-dealing" move) to keep control.
 *
 * Before that, a Monte Carlo search: from each candidate line it plays many
 * quick games to the end with sensible rules (draw safe lines while there
 * are any; then open the smallest chain; when eating a chain, keep control by
 * double-dealing if long chains remain), and hands positions with few lines
 * left to the solver. Results are scored as wins, draws and losses.
 */
export interface DotsLevel extends BotLevel {
  /** Playouts per move before the solver takes over. */
  nodes: number;
  /** Solve exactly once this many lines (or fewer) are left. */
  solve: number;
  /** Random noise added to each root move's rate, so weaker bots err. */
  noise: number;
}

export const DOTS_LEVELS: Record<string, DotsLevel> = {
  beginner: { id: "beginner", name: "Beginner bot", iterations: 0, playoutDepth: 0, nodes: 300, solve: 0, noise: 0.08 },
  club: { id: "club", name: "Club bot", iterations: 0, playoutDepth: 0, nodes: 3000, solve: 20, noise: 0.01 },
  expert: { id: "expert", name: "Expert bot", iterations: 0, playoutDepth: 0, nodes: 20000, solve: 28, noise: 0 },
};

interface Geo {
  n: number;
  L: number;
  /** Boxes on each line. */
  boxes: number[][];
  /** Lines of each box. */
  sides: number[][];
  z1: Int32Array;
  z2: Int32Array;
}

const GEO = new Map<number, Geo>();
function geo(n: number): Geo {
  const got = GEO.get(n);
  if (got) return got;
  const L = 2 * n * (n + 1);
  let seed = 0x2545f491;
  const rnd = () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return seed | 0;
  };
  const g: Geo = { n, L, boxes: boxesOfLine(n), sides: boxSides(n), z1: Int32Array.from({ length: L }, rnd), z2: Int32Array.from({ length: L }, rnd) };
  GEO.set(n, g);
  return g;
}

/** Mutable position: lines drawn and the number of drawn sides of each box. */
class Pos {
  readonly g: Geo;
  readonly lines: Uint8Array;
  readonly cnt: Uint8Array;
  free: number;
  h1 = 0;
  h2 = 0;
  constructor(g: Geo, lines: ArrayLike<boolean | number>) {
    this.g = g;
    this.lines = new Uint8Array(g.L);
    this.cnt = new Uint8Array(g.n * g.n);
    this.free = g.L;
    for (let l = 0; l < g.L; l++) if (lines[l]) this.draw(l);
  }
  /** Draws a line; returns how many boxes it completed. */
  draw(l: number): number {
    this.lines[l] = 1;
    this.free--;
    this.h1 ^= this.g.z1[l];
    this.h2 ^= this.g.z2[l];
    let done = 0;
    for (const b of this.g.boxes[l]) if (++this.cnt[b] === 4) done++;
    return done;
  }
  undraw(l: number): void {
    this.lines[l] = 0;
    this.free++;
    this.h1 ^= this.g.z1[l];
    this.h2 ^= this.g.z2[l];
    for (const b of this.g.boxes[l]) this.cnt[b]--;
  }
  key(): number {
    return (this.h1 >>> 0) * 2097152 + ((this.h2 >>> 0) & 0x1fffff);
  }
  /** The free side of a box with three sides drawn. */
  freeSide(b: number): number {
    for (const l of this.g.sides[b]) if (!this.lines[l]) return l;
    return -1;
  }
  /** The box on the other side of line l from box b, or -1. */
  other(l: number, b: number): number {
    const bs = this.g.boxes[l];
    return bs.length === 2 ? (bs[0] === b ? bs[1] : bs[0]) : -1;
  }
}

/**
 * Moves worth trying, with the two standard simplifications. `forced` is set
 * when a free box can be taken with nothing to decide.
 */
function solverMoves(p: Pos): number[] {
  const { g } = p;
  const N = g.n * g.n;
  const capture: number[] = [];
  const decline: number[] = [];
  for (let b = 0; b < N; b++) {
    if (p.cnt[b] !== 3) continue;
    const l = p.freeSide(b);
    const o = p.other(l, b);
    // Taking this box opens nothing new (or takes two at once): just take it.
    if (o < 0 || p.cnt[o] !== 2) return [l];
    // A chain being eaten: o becomes takeable next. At the chain's end (o's other free side leads nowhere new), leaving the last two is the alternative.
    capture.push(l);
    let l2 = -1;
    for (const x of g.sides[o]) if (!p.lines[x] && x !== l) l2 = x;
    if (l2 >= 0) decline.push(l2);
  }
  if (capture.length) return [...new Set([...capture, ...decline])];
  // No box to take: safe lines first, then sacrifices.
  const safe: number[] = [];
  const give: Array<{ l: number; k: number }> = [];
  for (let l = 0; l < g.L; l++) {
    if (p.lines[l]) continue;
    let worst = 0;
    for (const b of g.boxes[l]) worst = Math.max(worst, p.cnt[b]);
    if (worst < 2) safe.push(l);
    else give.push({ l, k: worst });
  }
  return [...safe, ...give.map((x) => x.l)];
}

interface Entry {
  v: number;
  flag: number;
}

export class Solver {
  nodes = 0;
  tt = new Map<number, Entry>();
  constructor(public budget = Infinity) {}

  /** Net boxes the player to move will gain from here with best play, or NaN when over budget. */
  value(p: Pos, alpha = -99, beta = 99): number {
    if (p.free === 0) return 0;
    this.nodes++;
    if (this.nodes > this.budget) return NaN;
    const key = p.key();
    const hit = this.tt.get(key);
    if (hit) {
      if (hit.flag === 0) return hit.v;
      if (hit.flag === 1 && hit.v >= beta) return hit.v;
      if (hit.flag === 2 && hit.v <= alpha) return hit.v;
    }
    const a0 = alpha;
    let best = -99;
    for (const l of solverMoves(p)) {
      const got = p.draw(l);
      const sub = got ? this.value(p, alpha - got, beta - got) : this.value(p, -beta, -alpha);
      p.undraw(l);
      if (Number.isNaN(sub)) return NaN;
      const v = got ? got + sub : -sub;
      if (v > best) best = v;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    this.tt.set(key, { v: best, flag: best <= a0 ? 2 : best >= beta ? 1 : 0 });
    return best;
  }
}

/** Exact value of each legal line for the player to move (net boxes from here), or null if over budget. */
function solveRoot(p: Pos, solver: Solver): Array<{ l: number; v: number }> | null {
  const out: Array<{ l: number; v: number }> = [];
  for (let l = 0; l < p.g.L; l++) {
    if (p.lines[l]) continue;
    const got = p.draw(l);
    const sub = solver.value(p);
    p.undraw(l);
    if (Number.isNaN(sub)) return null;
    out.push({ l, v: got ? got + sub : -sub });
  }
  return out;
}

/** Boxes the player to move takes by always closing a box, without moving. */
function takeAll(p: Pos, drawn: number[]): number {
  let total = 0;
  for (;;) {
    let line = -1;
    for (let b = 0; b < p.cnt.length && line < 0; b++) if (p.cnt[b] === 3) line = p.freeSide(b);
    if (line < 0) return total;
    total += p.draw(line);
    drawn.push(line);
  }
}

/**
 * One quick game to the end from `p` with sensible rules. Returns the net
 * boxes for the player to move at the start. Restores `p`.
 */
function playout(p: Pos, rng: Rng, solver: Solver | null, solveAt: number): number {
  const drawn: number[] = [];
  let sign = 1;
  let net = 0;
  const { g } = p;
  const N = g.n * g.n;
  while (p.free > 0) {
    if (solver && p.free <= solveAt) {
      const v = solver.value(p);
      if (!Number.isNaN(v)) {
        net += sign * v;
        break;
      }
    }
    // Boxes to take: take them, except keep control at a chain's end when it pays.
    let took = false;
    for (let b = 0; b < N && !took; b++) {
      if (p.cnt[b] !== 3) continue;
      const l = p.freeSide(b);
      const o = p.other(l, b);
      if (o >= 0 && p.cnt[o] === 2) {
        let l2 = -1;
        for (const x of g.sides[o]) if (!p.lines[x] && x !== l) l2 = x;
        const o2 = l2 >= 0 ? p.other(l2, o) : -1;
        const end = l2 >= 0 && (o2 < 0 || p.cnt[o2] < 2);
        // Exactly two boxes left in this chain, and no other box to take: decline if long chains remain elsewhere.
        if (end && countThree(p) === 1 && longChainsLeft(p, [b, o])) {
          p.draw(l2);
          drawn.push(l2);
          sign = -sign;
          took = true;
          break;
        }
      }
      const got = p.draw(l);
      drawn.push(l);
      net += sign * got;
      took = true;
    }
    if (took) continue;
    // A safe line if there is one; else open the component that gives away least.
    const safe: number[] = [];
    for (let l = 0; l < g.L; l++) {
      if (p.lines[l]) continue;
      let worst = 0;
      for (const b of g.boxes[l]) worst = Math.max(worst, p.cnt[b]);
      if (worst < 2) safe.push(l);
    }
    let line: number;
    if (safe.length) line = safe[Math.floor(rng() * safe.length)];
    else {
      let best = -1;
      let bestK = Infinity;
      for (let l = 0; l < g.L; l++) {
        if (p.lines[l]) continue;
        p.draw(l);
        const tmp: number[] = [];
        const k = takeAll(p, tmp);
        for (let i = tmp.length - 1; i >= 0; i--) p.undraw(tmp[i]);
        p.undraw(l);
        const score = k + rng() * 0.5;
        if (score < bestK) {
          bestK = score;
          best = l;
        }
      }
      line = best;
    }
    const got = p.draw(line);
    drawn.push(line);
    net += sign * got;
    if (!got) sign = -sign;
  }
  for (let i = drawn.length - 1; i >= 0; i--) p.undraw(drawn[i]);
  return net;
}

function countThree(p: Pos): number {
  let k = 0;
  for (let b = 0; b < p.cnt.length; b++) if (p.cnt[b] === 3) k++;
  return k;
}

/** Is there a chain of three or more boxes (or a loop) left, apart from `skip`? Checked by two-sided boxes in a row. */
function longChainsLeft(p: Pos, skip: number[]): boolean {
  const { g } = p;
  const N = g.n * g.n;
  const seen = new Uint8Array(N);
  for (const s of skip) seen[s] = 1;
  for (let b = 0; b < N; b++) {
    if (seen[b] || p.cnt[b] !== 2) continue;
    // Flood the run of two-sided boxes.
    let size = 0;
    const stack = [b];
    seen[b] = 1;
    while (stack.length) {
      const x = stack.pop()!;
      size++;
      for (const l of g.sides[x]) {
        if (p.lines[l]) continue;
        const o = p.other(l, x);
        if (o >= 0 && !seen[o] && p.cnt[o] === 2) {
          seen[o] = 1;
          stack.push(o);
        }
      }
    }
    if (size >= 3) return true;
  }
  return false;
}

interface Kid {
  l: number;
  n: number;
  w: number;
}

export function dotsSearch(state: DotsState, level: DotsLevel, rng: Rng): SearchResult<DotsMove> {
  const g = geo(state.n);
  const p = new Pos(g, state.lines);
  const myLead = state.score[state.toMove] - state.score[1 - state.toMove];
  const asRate = (net: number) => (myLead + net > 0 ? 1 : myLead + net < 0 ? 0 : 0.5);
  const legal: number[] = [];
  for (let l = 0; l < g.L; l++) if (!p.lines[l]) legal.push(l);
  if (legal.length === 0) throw new Error("No legal moves to search");

  const finish = (list: Array<{ l: number; rate: number; visits: number }>, iterations: number): SearchResult<DotsMove> => {
    const top = Math.max(...list.map((x) => x.visits));
    const scored = list.map((x) => ({ ...x, k: x.visits >= top / 8 ? x.rate + (rng() - 0.5) * 2 * level.noise : -1 }));
    const [chosen, ...rest] = level.noise > 0 ? scored.slice().sort((a, b) => b.k - a.k) : scored;
    rest.sort((a, b) => b.visits - a.visits || b.rate - a.rate);
    return { move: { line: chosen.l }, candidates: [chosen, ...rest].map((x) => ({ move: { line: x.l }, visits: x.visits, winRate: x.rate })), iterations };
  };

  // Few lines left: solve exactly.
  if (level.solve > 0 && p.free <= level.solve) {
    const solver = new Solver(600000);
    const exact = solveRoot(p, solver);
    if (exact) {
      // Rate by the result (win, draw, loss); among equals, by margin.
      const list = exact
        .map((x) => ({ l: x.l, rate: asRate(x.v), visits: 1, v: x.v }))
        .sort((a, b) => b.rate - a.rate || b.v - a.v);
      return finish(list, solver.nodes);
    }
  }

  // Otherwise: Monte Carlo over the legal lines, one level deep, with bandit allocation.
  const solver = level.solve > 0 ? new Solver(Infinity) : null;
  const solveAt = Math.min(level.solve, 12);
  // Obviously bad lines (giving boxes away while safe lines remain) are left out.
  const shortlist = solverMoves(p);
  const kids: Kid[] = shortlist.map((l) => ({ l, n: 0, w: 0 }));
  let total = 0;
  for (let it = 0; it < level.nodes; it++) {
    // UCB1 at the root.
    let best = kids[0];
    let bestV = -Infinity;
    for (const k of kids) {
      const v = k.n === 0 ? 1e9 + rng() : k.w / k.n + 0.7 * Math.sqrt(Math.log(total + 1) / k.n);
      if (v > bestV) {
        bestV = v;
        best = k;
      }
    }
    const got = p.draw(best.l);
    const sub = playout(p, rng, solver, solveAt);
    p.undraw(best.l);
    const net = got ? got + sub : -sub;
    best.n++;
    best.w += asRate(net);
    total++;
    if (solver && solver.tt.size > 2_000_000) solver.tt.clear();
  }
  const list = kids.map((k) => ({ l: k.l, rate: k.n ? k.w / k.n : 0, visits: k.n })).sort((a, b) => b.visits - a.visits || b.rate - a.rate);
  return finish(list, total);
}

export { Pos, geo };

import type { BotLevel, SearchResult } from "../../bots/mcts";
import type { Rng } from "../../core/rng";
import type { PlayerId } from "../../core/game";
import { gomokuEngine, mark, type GomokuMove, type GomokuState } from "./engine";
import { mctsSearch } from "../../bots/mcts";

/**
 * A threat-aware Gomoku player written for this site.
 *
 * Every empty point is classified, for each colour and each of the four
 * directions, by the strongest line a stone there would make (five, open four,
 * four, open three, three, open two, two). Classifications come from a lookup
 * table over the ten neighbouring cells, built on first use, so they respect
 * the "exactly five" switch. On top of that, each move:
 * - forced replies come first: win now, block a four, answer an open three
 *   (block it, or counter with a four);
 * - a threat-space search looks for a forced win by a chain of fours (VCF),
 *   then by fours and open threes (VCT), and plays it;
 * - moves that would leave the opponent such a forced win are dropped;
 * - among the rest, a Monte Carlo tree search plays thousands of practice
 *   games over the best-looking points and picks the move that won most.
 * `nodes` sets the effort: practice games are nodes / 20, and the threat
 * searches get a share of it, so a browser can cap it for what-if lines.
 */
export interface GomokuLevel extends BotLevel {
  /** Plies of alpha-beta used to rate a single forced reply. */
  depth: number;
  /** Effort budget (see above). */
  nodes: number;
  /** Points kept on the shortlist. */
  width: number;
  /** Longest VCF sequence looked for, in own moves. 0 = none. */
  vcf: number;
  /** Longest VCT sequence (fours and threes) looked for, in own moves. 0 = none. */
  vct: number;
  /** Not used by this player (it picks the most-tried move); kept for the shared level shape. */
  noise: number;
}

export const GOMOKU_LEVELS: Record<string, GomokuLevel> = {
  beginner: { id: "beginner", name: "Beginner bot", iterations: 0, playoutDepth: 0, depth: 2, nodes: 3000, width: 8, vcf: 0, vct: 0, noise: 0 },
  club: { id: "club", name: "Club bot", iterations: 0, playoutDepth: 0, depth: 2, nodes: 30000, width: 10, vcf: 8, vct: 2, noise: 0 },
  expert: { id: "expert", name: "Expert bot", iterations: 0, playoutDepth: 0, depth: 2, nodes: 160000, width: 12, vcf: 14, vct: 4, noise: 0 },
};

// Line codes for one direction, after placing a stone.
const NONE = 0, TWO = 1, OPEN2 = 2, THREE = 3, OPEN3 = 4, FOUR = 5, OPEN4 = 6, FIVE = 7;
const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]] as const;
const R = 5; // cells looked at on each side
const POW3 = Array.from({ length: 2 * R }, (_, i) => 3 ** i);

/** Lazily filled tables: index = neighbour cells in base 3 (0 empty, 1 own, 2 blocked). */
const TABLES: Record<string, Int8Array> = {};
function table(exact: boolean): Int8Array {
  const k = exact ? "x" : "f";
  if (!TABLES[k]) TABLES[k] = new Int8Array(3 ** (2 * R)).fill(-1);
  return TABLES[k];
}

/** Winning points (cells completing five through the centre) of a segment; centre = R. */
function fivePoints(seg: number[], exact: boolean): number[] {
  const out: number[] = [];
  for (let x = 0; x < seg.length; x++) {
    if (seg[x] !== 0) continue;
    seg[x] = 1;
    if (makesFive(seg, R, exact)) out.push(x);
    seg[x] = 0;
  }
  return out;
}

function makesFive(seg: number[], i: number, exact: boolean): boolean {
  let a = i;
  let b = i;
  while (a > 0 && seg[a - 1] === 1) a--;
  while (b < seg.length - 1 && seg[b + 1] === 1) b++;
  const len = b - a + 1;
  if (!exact) return len >= 5;
  // A run of five through the centre never touches the window's edge, so its true length is known.
  return len === 5;
}

function classifySeg(seg: number[], exact: boolean, level: number): number {
  if (makesFive(seg, R, exact)) return FIVE;
  const w = fivePoints(seg, exact).length;
  if (w >= 2) return OPEN4;
  if (w === 1) return FOUR;
  if (level === 0) return NONE;
  let best = NONE;
  for (let x = 0; x < seg.length; x++) {
    if (seg[x] !== 0) continue;
    seg[x] = 1;
    const c = classifySeg(seg, exact, level - 1);
    seg[x] = 0;
    const lift = c === OPEN4 ? OPEN3 : c === FOUR ? THREE : c === OPEN3 ? OPEN2 : c === THREE ? TWO : NONE;
    if (lift > best) best = lift;
    if (best === OPEN3) break;
  }
  return best;
}

function lookup(exact: boolean, idx: number): number {
  const t = table(exact);
  let v = t[idx];
  if (v >= 0) return v;
  const seg: number[] = new Array(2 * R + 1);
  let rest = idx;
  for (let i = 0; i < 2 * R; i++) {
    const d = rest % 3;
    rest = (rest - d) / 3;
    seg[i < R ? i : i + 1] = d;
  }
  seg[R] = 1;
  // Blocked cells (2) cannot hold a stone; mark them as a third value the helpers never treat as own or empty.
  for (let i = 0; i < seg.length; i++) if (seg[i] === 2) seg[i] = 3;
  v = classifySeg(seg, exact, 2);
  t[idx] = v;
  return v;
}

const W_LINE = [0, 3, 12, 20, 80, 100, 400, 600];

/** Points classified by threat. */
const T_FIVE = 6, T_WIN = 5, T_DOUBLE3 = 4, T_FOUR = 3, T_OPEN3 = 2, T_SOME = 1;

export class Board {
  readonly n: number;
  readonly cells: Int8Array;
  readonly near: Int16Array;
  readonly exact: boolean;
  /** [colour][point * 4 + dir] cached neighbour index. */
  h1 = 0;
  h2 = 0;
  stones = 0;
  readonly z1: Int32Array;
  readonly z2: Int32Array;
  /** Per colour (1,2), per point, cached per-direction codes; -1 = stale. */
  readonly codes: Int8Array[];
  /** Per colour, per point: cached pointValue, packed as threat * 1e7 + value; -1 = stale. */
  readonly pv: Float64Array[];

  constructor(s: GomokuState) {
    this.n = s.n;
    this.exact = s.options.exactFive;
    const N = s.n * s.n;
    this.cells = new Int8Array(N);
    this.near = new Int16Array(N);
    this.z1 = new Int32Array(N * 3);
    this.z2 = new Int32Array(N * 3);
    let seed = 0x9e3779b9;
    const rnd = () => {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      return seed | 0;
    };
    for (let i = 0; i < N * 3; i++) {
      this.z1[i] = rnd();
      this.z2[i] = rnd();
    }
    this.codes = [new Int8Array(0), new Int8Array(N * 4).fill(-1), new Int8Array(N * 4).fill(-1)];
    this.pv = [new Float64Array(0), new Float64Array(N).fill(-1), new Float64Array(N).fill(-1)];
    for (let i = 0; i < N; i++) if (s.board[i]) this.place(i, s.board[i]);
  }

  key(toMove: number): number {
    return ((this.h1 >>> 0) % 2097152) * 4294967296 + (this.h2 >>> 0) + toMove * 0.5;
  }

  place(p: number, c: number): void {
    this.cells[p] = c;
    this.h1 ^= this.z1[p * 3 + c];
    this.h2 ^= this.z2[p * 3 + c];
    this.stones++;
    this.touch(p, 1);
  }

  remove(p: number): void {
    const c = this.cells[p];
    this.cells[p] = 0;
    this.h1 ^= this.z1[p * 3 + c];
    this.h2 ^= this.z2[p * 3 + c];
    this.stones--;
    this.touch(p, -1);
  }

  private touch(p: number, d: number): void {
    const n = this.n;
    const r0 = Math.floor(p / n);
    const c0 = p % n;
    for (let r = Math.max(0, r0 - 2); r <= Math.min(n - 1, r0 + 2); r++)
      for (let c = Math.max(0, c0 - 2); c <= Math.min(n - 1, c0 + 2); c++) this.near[r * n + c] += d;
    // On each line through p (within R), that direction's code is stale, and so is the point's value.
    for (let di = 0; di < 4; di++) {
      const [dr, dc] = DIRS[di];
      for (let k = -R; k <= R; k++) {
        const r = r0 + k * dr;
        const c = c0 + k * dc;
        if (r < 0 || r >= n || c < 0 || c >= n) continue;
        const q = r * n + c;
        this.codes[1][q * 4 + di] = -1;
        this.codes[2][q * 4 + di] = -1;
        this.pv[1][q] = -1;
        this.pv[2][q] = -1;
      }
    }
  }

  /** Line code of a stone of colour c on empty point p, direction d. */
  code(p: number, c: number, d: number): number {
    const cache = this.codes[c];
    const ci = p * 4 + d;
    const got = cache[ci];
    if (got >= 0) return got;
    const n = this.n;
    const [dr, dc] = DIRS[d];
    const r0 = Math.floor(p / n);
    const c0 = p % n;
    let idx = 0;
    let j = 0;
    for (let k = -R; k <= R; k++) {
      if (k === 0) continue;
      const r = r0 + k * dr;
      const cc = c0 + k * dc;
      let v = 2;
      if (r >= 0 && r < n && cc >= 0 && cc < n) {
        const x = this.cells[r * n + cc];
        v = x === 0 ? 0 : x === c ? 1 : 2;
      }
      idx += v * POW3[j++];
    }
    const v = lookup(this.exact, idx);
    cache[ci] = v;
    return v;
  }

  /** Threat class and a value of a stone of colour c on p. */
  pointValue(p: number, c: number): { threat: number; value: number } {
    const packed = this.pv[c][p];
    if (packed >= 0) {
      const threat = Math.floor(packed / 1e7);
      return { threat, value: packed - threat * 1e7 };
    }
    const r = this.pointValueRaw(p, c);
    this.pv[c][p] = r.threat * 1e7 + r.value;
    return r;
  }

  private pointValueRaw(p: number, c: number): { threat: number; value: number } {
    let n4o = 0, n4 = 0, n3o = 0, value = 0;
    for (let d = 0; d < 4; d++) {
      const k = this.code(p, c, d);
      if (k === FIVE) return { threat: T_FIVE, value: W_LINE[FIVE] };
      if (k === OPEN4) n4o++;
      else if (k === FOUR) n4++;
      else if (k === OPEN3) n3o++;
      value += W_LINE[k];
    }
    let threat = 0;
    if (n4o || n4 >= 2 || (n4 && n3o)) threat = T_WIN;
    else if (n3o >= 2) threat = T_DOUBLE3;
    else if (n4) threat = T_FOUR;
    else if (n3o) threat = T_OPEN3;
    else if (value >= W_LINE[OPEN2]) threat = T_SOME;
    return { threat, value };
  }

  empties(): number[] {
    const out: number[] = [];
    if (this.stones === 0) {
      const m = Math.floor(this.n / 2);
      return [m * this.n + m];
    }
    for (let i = 0; i < this.cells.length; i++) if (this.cells[i] === 0 && this.near[i] > 0) out.push(i);
    return out;
  }
}

interface Scan {
  /** Points where the mover wins now. */
  myFive: number[];
  /** Points where the opponent would win (the mover must block). */
  foeFive: number[];
  /** Mover's four-making points (and winning threats). */
  myFour: number[];
  /** Points where the opponent would make an unstoppable threat. */
  foeWin: number[];
  myWin: number[];
  /** Points where the mover would make two open threes at once. */
  myDouble: number;
  ranked: Array<{ p: number; v: number }>;
  mySum: number;
  foeSum: number;
}

function scan(b: Board, me: number): Scan {
  const foe = 3 - me;
  const s: Scan = { myFive: [], foeFive: [], myFour: [], foeWin: [], myWin: [], myDouble: 0, ranked: [], mySum: 0, foeSum: 0 };
  for (const p of b.empties()) {
    const a = b.pointValue(p, me);
    const d = b.pointValue(p, foe);
    if (a.threat === T_FIVE) s.myFive.push(p);
    if (d.threat === T_FIVE) s.foeFive.push(p);
    if (a.threat === T_FOUR || a.threat === T_WIN) s.myFour.push(p);
    if (a.threat === T_WIN) s.myWin.push(p);
    if (a.threat === T_DOUBLE3) s.myDouble++;
    if (d.threat === T_WIN || d.threat === T_DOUBLE3) s.foeWin.push(p);
    s.mySum += a.value;
    s.foeSum += d.value;
    // Ordering: decisive threats first, ours ahead of the opponent's.
    const bonus = (t: number, w: number) => (t === T_WIN ? 20000 * w : t === T_DOUBLE3 ? 5000 * w : 0);
    s.ranked.push({ p, v: a.value + 0.8 * d.value + bonus(a.threat, 1) + bonus(d.threat, 0.8) });
  }
  s.ranked.sort((x, y) => y.v - x.v || x.p - y.p);
  return s;
}

const WIN = 1_000_000;

/** Static value for the side to move (me), in eval units. */
function evaluate(b: Board, me: number): number {
  return evalScan(scan(b, me));
}

function evalScan(s: Scan): number {
  if (s.myFive.length) return WIN - 1;
  if (s.foeFive.length >= 2) return -(WIN - 2);
  if (s.foeFive.length === 0 && s.myWin.length) return WIN / 2;
  // The opponent's open three costs the mover a tempo to answer, unless the mover can counter with fours.
  const pressed = s.foeWin.length && !s.myFour.length ? 400 : 0;
  // A double three to play next, with no open three to answer first, usually wins.
  const attack = s.myDouble && !s.foeWin.length ? 800 : 0;
  return Math.round(s.mySum - s.foeSum + 150 - pressed + attack);
}

export function toWinRate(v: number): number {
  if (v >= WIN / 2) return 0.99;
  if (v <= -WIN / 2) return 0.01;
  return 0.02 + 0.96 / (1 + Math.exp(-v / 800));
}

class Searcher {
  nodes = 0;
  budget: number;
  out = false;
  tt = new Map<number, { depth: number; value: number; flag: number; best: number }>();
  constructor(readonly b: Board, readonly level: GomokuLevel) {
    this.budget = level.nodes;
  }

  /** Moves worth searching for the mover `me`. */
  moves(me: number, width: number, s: Scan = scan(this.b, me), ply = 0): { list: number[]; terminal: number | null } {
    if (s.myFive.length) return { list: [s.myFive[0]], terminal: WIN - 1 };
    // Facing an open four: block one end, or delay with fours of our own (which might win first).
    if (s.foeFive.length >= 2) return { list: [s.foeFive[0], ...s.myFour.filter((p) => p !== s.foeFive[0])], terminal: null };
    if (s.foeFive.length === 1) return { list: s.foeFive, terminal: null };
    if (s.myWin.length) return { list: [s.myWin[0]], terminal: null };
    if (s.foeWin.length) {
      // Defend: block the threat points or counter with a four.
      const set = new Set<number>([...s.foeWin, ...s.myFour]);
      // Also the points that answer the opponent's open threes from the side (any point that lowers their best threat).
      for (const p of defences(this.b, 3 - me, s.foeWin)) set.add(p);
      let list = s.ranked.filter((x) => set.has(x.p)).map((x) => x.p);
      if (!list.length) list = s.ranked.slice(0, width).map((x) => x.p);
      // At the root, prefer defences after which the opponent has no short forced win left.
      if (ply === 0 && this.level.vct > 0 && list.length > 1) {
        const foe = 3 - me;
        const c: Counter = { nodes: 0, budget: Math.max(1000, this.budget / 4), out: false };
        const safe = list.filter((p) => {
          if (c.out) return true;
          this.b.place(p, me);
          const lost = vcf(this.b, foe, Math.min(this.level.vcf, 10), c) || threatWin(this.b, foe, Math.min(this.level.vct, 3), true, c) >= 0;
          this.b.remove(p);
          return !lost;
        });
        this.nodes += c.nodes;
        if (safe.length && !c.out) list = safe;
      }
      return { list, terminal: null };
    }
    const quiet = s.ranked.slice(0, width).map((x) => x.p);
    // Near the root, look for a hidden threat: a win by fours the opponent could start next move. Then only moves that stop it (or our own fours) are searched.
    if (ply <= 1 && this.level.vcf > 0) {
      const foe = 3 - me;
      const lim = Math.min(this.level.vcf, 10);
      // Its own budget, so a long hunt for threats never cuts the main search short.
      const c: Counter = { nodes: 0, budget: Math.max(1000, this.budget / (ply === 0 ? 4 : 40)), out: false };
      // At the root, also a short win by threes and fours (a VCT): the kind of attack that most often beats a defender.
      const threatened = () => vcf(this.b, foe, lim, c) || (ply === 0 && this.level.vct > 0 && threatWin(this.b, foe, Math.min(this.level.vct, 3), true, c) >= 0);
      const hit = threatened();
      if (hit && !c.out) {
        const pool = [...new Set([...s.ranked.slice(0, 20).map((x) => x.p), ...s.myFour])];
        const safe = pool.filter((p) => {
          if (s.myFour.includes(p) || c.out) return true;
          this.b.place(p, me);
          const still = threatened();
          this.b.remove(p);
          return !still;
        });
        this.nodes += c.nodes;
        if (safe.length && !c.out) return { list: safe.slice(0, Math.max(width, 6)), terminal: null };
      } else this.nodes += c.nodes;
    }
    return { list: quiet, terminal: null };
  }

  search(me: number, depth: number, alpha: number, beta: number, ply: number): number {
    this.nodes++;
    if (this.nodes > this.budget) this.out = true;
    const b = this.b;
    if (b.stones >= b.cells.length) return 0;
    const key = b.key(me);
    const hit = this.tt.get(key);
    if (hit && hit.depth >= depth) {
      if (hit.flag === 0) return hit.value;
      if (hit.flag === 1 && hit.value >= beta) return hit.value;
      if (hit.flag === 2 && hit.value <= alpha) return hit.value;
    }
    const sc = scan(b, me);
    const { list, terminal } = this.moves(me, this.level.width, sc, depth > 0 ? ply : 99);
    if (terminal !== null) return terminal - ply;
    // Forced replies do not use up depth (a short threat extension).
    const forced = list.length === 1 && ply < 30;
    if (depth <= 0 && !forced) {
      let v = evalScan(sc);
      if (v < WIN / 2 && this.level.vcf && sc.myFour.length && vcf(b, me, Math.min(this.level.vcf, 6), this)) v = WIN / 2;
      return v;
    }
    const order = hit && hit.best >= 0 && list.includes(hit.best) ? [hit.best, ...list.filter((p) => p !== hit.best)] : list;
    const a0 = alpha;
    let best = -Infinity;
    let bestMove = -1;
    for (const p of order) {
      b.place(p, me);
      const v = -this.search(3 - me, forced ? depth : depth - 1, -beta, -alpha, ply + 1);
      b.remove(p);
      if (v > best) {
        best = v;
        bestMove = p;
      }
      if (best > alpha) alpha = best;
      if (alpha >= beta || this.out) break;
    }
    if (!this.out) this.tt.set(key, { depth, value: best, flag: best <= a0 ? 2 : best >= beta ? 1 : 0, best: bestMove });
    return best;
  }
}

/** Points that weaken the opponent's winning threats at `pts` (the points themselves and their line neighbours). */
function defences(b: Board, foe: number, pts: number[]): number[] {
  const out: number[] = [];
  const n = b.n;
  for (const p of pts) {
    const r0 = Math.floor(p / n);
    const c0 = p % n;
    for (const [dr, dc] of DIRS)
      for (let k = -4; k <= 4; k++) {
        if (!k) continue;
        const r = r0 + k * dr;
        const c = c0 + k * dc;
        if (r < 0 || r >= n || c < 0 || c >= n) continue;
        const q = r * n + c;
        if (b.cells[q] !== 0) continue;
        // Keep q if a stone there stops p being a winning threat.
        b.place(q, 3 - foe);
        const still = b.pointValue(p, foe).threat;
        b.remove(q);
        if (still < T_DOUBLE3) out.push(q);
      }
  }
  return out;
}

type Counter = { nodes: number; budget: number; out: boolean };

/**
 * Threat-space search: can `me` (to move) force five by a chain of threats
 * the opponent must answer? With `three` false only fours count (VCF,
 * victory by continuous fours); with `three` true open threes count too
 * (VCT), and the opponent may answer a three by blocking it anywhere that
 * works or by making a four of its own. Returns the first move of a forced
 * win, or -1.
 */
export function threatWin(b: Board, me: number, left: number, three: boolean, counter: Counter): number {
  counter.nodes++;
  if (counter.nodes > counter.budget) {
    counter.out = true;
    return -1;
  }
  const foe = 3 - me;
  const tries: Array<{ p: number; t: number; v: number }> = [];
  let foeFive = -1;
  for (const p of b.empties()) {
    const a = b.pointValue(p, me);
    if (a.threat === T_FIVE) return p;
    if (foeFive < 0 && b.pointValue(p, foe).threat === T_FIVE) foeFive = p;
    if (a.threat >= T_FOUR || (three && a.threat >= T_OPEN3)) tries.push({ p, t: a.threat, v: a.value });
  }
  if (left <= 0) return -1;
  // The opponent threatens five: only a block can keep the attack going.
  const list = (foeFive >= 0 ? tries.filter((x) => x.p === foeFive) : tries).sort((x, y) => y.t - x.t || y.v - x.v).slice(0, three ? 6 : 20);
  for (const { p } of list) {
    b.place(p, me);
    const replies = defenderReplies(b, me, three);
    let win = replies !== null;
    if (replies)
      for (const q of replies) {
        b.place(q, foe);
        const w = threatWin(b, me, left - 1, three, counter);
        b.remove(q);
        if (w < 0) {
          win = false;
          break;
        }
      }
    b.remove(p);
    if (win) return p;
    if (counter.out) return -1;
  }
  return -1;
}

/**
 * The opponent's sensible answers after `me` made a threat, or null when the
 * threat fails at once (the opponent can make five, or the move threatened
 * nothing). An empty list means the threat cannot be answered.
 */
function defenderReplies(b: Board, me: number, three: boolean): number[] | null {
  const foe = 3 - me;
  const fives: number[] = [];
  const wins: number[] = [];
  const foeFours: number[] = [];
  for (const q of b.empties()) {
    const a = b.pointValue(q, me);
    if (a.threat === T_FIVE) fives.push(q);
    else if (a.threat === T_WIN || a.threat === T_DOUBLE3) wins.push(q);
    const d = b.pointValue(q, foe);
    if (d.threat === T_FIVE) return null;
    if (d.threat === T_FOUR || d.threat === T_WIN) foeFours.push(q);
  }
  if (fives.length >= 2) return [];
  if (fives.length === 1) return fives;
  if (!three || wins.length === 0) return null;
  return [...new Set([...wins, ...defences(b, me, wins), ...foeFours])];
}

function vcf(b: Board, me: number, left: number, counter: Counter): boolean {
  return threatWin(b, me, left, false, counter) >= 0;
}

function evalAfter(b: Board, me: number, p: number): number {
  b.place(p, me);
  const v = -evaluate(b, 3 - me);
  b.remove(p);
  return v;
}

function valueAfter(s: Searcher, me: number, p: number, depth: number): number {
  s.b.place(p, me);
  const v = -s.search(3 - me, depth, -Infinity, Infinity, 1);
  s.b.remove(p);
  return v;
}

/**
 * The hybrid player: the forced-move and threat searches above decide any
 * position where a win or a must-answer threat exists; otherwise a Monte
 * Carlo tree search (practice games among the best-looking points) picks the
 * move, restricted to moves that leave the opponent no short forced win.
 */
export function gomokuSearch(state: GomokuState, level: GomokuLevel, rng: Rng): SearchResult<GomokuMove> {
  const b = new Board(state);
  const me = mark(state.toMove as PlayerId);
  const searcher = new Searcher(b, level);
  const sc = scan(b, me);
  const { list } = searcher.moves(me, 12, sc, 0);
  const out = (scored: Array<{ p: number; rate: number; n: number }>): SearchResult<GomokuMove> => ({
    move: { pt: scored[0].p },
    candidates: scored.map((x) => ({ move: { pt: x.p }, visits: x.n, winRate: x.rate })),
    iterations: searcher.nodes,
  });
  if (sc.myFive.length) return out([{ p: sc.myFive[0], rate: 1, n: 1 }]);
  if (level.vcf > 0) {
    const counter: Counter = { nodes: 0, budget: Math.max(2000, level.nodes / 4), out: false };
    let start = threatWin(b, me, level.vcf, false, counter);
    if (start < 0 && level.vct > 0) {
      counter.out = false;
      counter.budget = counter.nodes + Math.max(1000, level.nodes / 30);
      start = threatWin(b, me, level.vct, true, counter);
    }
    searcher.nodes += counter.nodes;
    if (start >= 0) return out([{ p: start, rate: 0.99, n: counter.nodes }, ...list.filter((p) => p !== start).slice(0, 2).map((p) => ({ p, rate: toWinRate(evalAfter(b, me, p)), n: 1 }))]);
  }
  if (list.length === 1) return out([{ p: list[0], rate: toWinRate(valueAfter(searcher, me, list[0], 2)), n: 1 }]);
  // Monte Carlo over the shortlist only.
  const engine = {
    ...gomokuEngine,
    searchMoves: (s: GomokuState) => (s === state ? list.map((pt) => ({ pt })) : gomokuEngine.searchMoves!(s)),
  };
  const r = mctsSearch(engine, state, { id: level.id, name: level.name, iterations: Math.max(50, Math.floor(level.nodes / 20)), playoutDepth: 24 }, rng);
  searcher.nodes += r.iterations;
  return { ...r, iterations: searcher.nodes };
}

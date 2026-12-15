/**
 * Trains the backgammon network (src/games/backgammon/net.ts) by self-play
 * with temporal-difference learning, the method of Tesauro's TD-Gammon.
 *
 * The network plays both sides, always choosing the play it rates best, and
 * after every turn nudges its estimate of the previous position towards its
 * estimate of the next one (and towards the real result at the end). No
 * outside data or engine is used, so the weights are entirely our own.
 *
 *   npx tsx scripts/backgammon-train.ts --games 200000 --out src/games/backgammon/weights.json
 *   npx tsx scripts/backgammon-train.ts --games 50000 --resume src/games/backgammon/weights.json
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { mulberry32 } from "../src/core/rng";
import { applyMove, gameResult, initialState, legalMovesInfo, openingRoll, rollDice, type BackgammonState } from "../src/games/backgammon/engine";
import { STANDARD } from "../src/games/backgammon/options";
import { encode, forward, INPUTS, type NetWeights } from "../src/games/backgammon/net";

const args = new Map<string, string>();
for (let i = 2; i < process.argv.length; i += 2) args.set(process.argv[i].replace(/^--/, ""), process.argv[i + 1]);
const games = Number(args.get("games") ?? 100000);
const out = args.get("out") ?? "src/games/backgammon/weights.json";
const hidden = Number(args.get("hidden") ?? 80);
const rng = mulberry32(Number(args.get("seed") ?? 7));
const lambda = Number(args.get("lambda") ?? 0.7);

function init(): NetWeights {
  const r = () => (rng() - 0.5) * 0.2;
  return { hidden, w1: Array.from({ length: hidden * INPUTS }, r), b1: Array.from({ length: hidden }, r), w2: Array.from({ length: hidden }, r), b2: 0 };
}

const w: NetWeights = args.has("resume") && existsSync(args.get("resume")!) ? JSON.parse(readFileSync(args.get("resume")!, "utf8")) : init();
const W1 = Float64Array.from(w.w1);
const B1 = Float64Array.from(w.b1);
const W2 = Float64Array.from(w.w2);
let B2 = w.b2;
const net: NetWeights = { hidden: w.hidden, w1: W1 as unknown as number[], b1: B1 as unknown as number[], w2: W2 as unknown as number[], b2: B2 };

// Eligibility traces for TD(lambda).
const E1 = new Float64Array(W1.length);
const EB1 = new Float64Array(B1.length);
const E2 = new Float64Array(W2.length);
let EB2 = 0;

const x = new Float64Array(INPUTS);
const h = new Float64Array(w.hidden);
const hs = new Float64Array(w.hidden);

/** Value of a position for the player to roll, with gradients added into the traces. */
function valueAndTrace(s: BackgammonState): number {
  encode(s, s.toMove, x);
  net.b2 = B2;
  const v = forward(net, x, h);
  const dv = v * (1 - v);
  for (let j = 0; j < w.hidden; j++) {
    const g2 = dv * h[j];
    E2[j] = lambda * E2[j] + g2;
    const gh = dv * W2[j] * h[j] * (1 - h[j]);
    EB1[j] = lambda * EB1[j] + gh;
    const row = j * INPUTS;
    for (let k = 0; k < INPUTS; k++) E1[row + k] = lambda * E1[row + k] + gh * x[k];
  }
  EB2 = lambda * EB2 + dv;
  return v;
}

function update(delta: number, alpha: number) {
  const a = alpha * delta;
  for (let i = 0; i < W1.length; i++) W1[i] += a * E1[i];
  for (let j = 0; j < W2.length; j++) {
    W2[j] += a * E2[j];
    B1[j] += a * EB1[j];
  }
  B2 += a * EB2;
}

/** The play the network rates best for the mover: lowest chance for the opponent, who rolls next. */
function bestPlay(s: BackgammonState): BackgammonState {
  const moves = legalMovesInfo(s).moves;
  let best: BackgammonState | null = null;
  let bestV = Infinity;
  for (const m of moves) {
    const after = applyMove(s, m);
    const r = gameResult(after);
    net.b2 = B2;
    const v = r ? (r.winner === s.toMove ? -1 : 2) : forward(net, encode(after, after.toMove, x), hs);
    if (v < bestV) {
      bestV = v;
      best = after;
    }
  }
  return best ?? applyMove(s, { steps: [] } as never);
}

const t0 = Date.now();
for (let g = 1; g <= games; g++) {
  const alpha = Math.max(0.02, 0.1 * Math.pow(0.5, g / 100000));
  E1.fill(0);
  EB1.fill(0);
  E2.fill(0);
  EB2 = 0;
  const open = openingRoll(rng);
  let s: BackgammonState = { ...initialState(STANDARD, open.first), dice: null };
  // Value of the previous to-roll position, from its roller's view.
  let prev = valueAndTrace(s);
  s = { ...s, dice: open.dice };
  for (;;) {
    const mover = s.toMove;
    const after = bestPlay(s);
    const r = gameResult(after);
    if (r) {
      // The previous position's roller (the mover) won or lost: target is the real result.
      update((r.winner === mover ? 1 : r.winner === null ? 0.5 : 0) - prev, alpha);
      break;
    }
    // TD step in the previous roller's view: their chance now is 1 minus the next roller's chance.
    net.b2 = B2;
    const nextPlain = forward(net, encode(after, after.toMove, x), hs);
    update(1 - nextPlain - prev, alpha);
    // The side to roll changes, so the traces change sign before the new gradient is added.
    for (let i = 0; i < E1.length; i++) E1[i] = -E1[i];
    for (let j = 0; j < W2.length; j++) {
      E2[j] = -E2[j];
      EB1[j] = -EB1[j];
    }
    EB2 = -EB2;
    const next = valueAndTrace(after);
    prev = next;
    s = { ...after, dice: rollDice(rng) };
  }
  if (g % Number(args.get("every") ?? 1000) === 0) {
    console.log(`${g} games, ${((Date.now() - t0) / 1000).toFixed(0)}s, alpha ${alpha.toFixed(3)}`);
    save();
  }
}
save();

function save() {
  const round = (a: ArrayLike<number>) => Array.from(a, (v) => Math.round(v * 1e4) / 1e4);
  writeFileSync(out, JSON.stringify({ hidden: w.hidden, w1: round(W1), b1: round(B1), w2: round(W2), b2: Math.round(B2 * 1e4) / 1e4 }));
}

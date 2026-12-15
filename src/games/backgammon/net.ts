import type { PlayerId } from "../../core/game";
import { checkersPerSide, ownAt, foeAt, type BackgammonState } from "./engine";

/**
 * A small neural network that estimates the chance to win a backgammon
 * position, in the style of Tesauro's TD-Gammon. We trained it ourselves by
 * self-play (scripts/backgammon-train.ts), so the weights are our own work.
 *
 * Input: the board from the point of view of the player about to roll.
 * Output: that player's chance to win the game.
 */
export const INPUTS = 198;

export interface NetWeights {
  hidden: number;
  /** hidden x INPUTS, row-major. */
  w1: number[];
  b1: number[];
  /** hidden. */
  w2: number[];
  b2: number;
}

/** Writes the input vector for `s`, seen by `p` (the player to roll), into `out`. */
export function encode(s: BackgammonState, p: PlayerId, out: Float64Array): Float64Array {
  const foe = (1 - p) as PlayerId;
  const n = checkersPerSide(s.options);
  let i = 0;
  for (const side of [p, foe] as const) {
    for (let k = 1; k <= 24; k++) {
      // Both sides' checkers are read on p's own point numbers, so the network sees one orientation.
      const c = side === p ? ownAt(s, p, k) : foeAt(s, p, k);
      out[i++] = c >= 1 ? 1 : 0;
      out[i++] = c >= 2 ? 1 : 0;
      out[i++] = c >= 3 ? 1 : 0;
      out[i++] = c > 3 ? (c - 3) / 2 : 0;
    }
  }
  out[i++] = s.bar[p] / 2;
  out[i++] = s.bar[foe] / 2;
  out[i++] = s.off[p] / n;
  out[i++] = s.off[foe] / n;
  // Pip counts (scaled), which help the race and the short game.
  let pipP = 25 * s.bar[p];
  let pipF = 25 * s.bar[foe];
  for (let k = 1; k <= 24; k++) {
    pipP += k * ownAt(s, p, k);
    pipF += (25 - k) * foeAt(s, p, k);
  }
  out[i++] = pipP / 160;
  out[i++] = pipF / 160;
  return out;
}

const sig = (x: number) => 1 / (1 + Math.exp(-x));

/** Forward pass. Fills `h` with hidden activations when given (for training). */
export function forward(w: NetWeights, x: Float64Array, h: Float64Array = new Float64Array(w.hidden)): number {
  let z = w.b2;
  for (let j = 0; j < w.hidden; j++) {
    let a = w.b1[j];
    const row = j * INPUTS;
    for (let k = 0; k < INPUTS; k++) {
      const v = x[k];
      if (v !== 0) a += w.w1[row + k] * v;
    }
    const hj = sig(a);
    h[j] = hj;
    z += w.w2[j] * hj;
  }
  return sig(z);
}

const scratch = new Float64Array(INPUTS);

/** Chance that the player to roll in `s` wins. */
export function rollerWins(w: NetWeights, s: BackgammonState): number {
  return forward(w, encode(s, s.toMove, scratch));
}

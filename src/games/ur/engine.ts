import type { GameResult } from "../../core/game";
import type { Rng } from "../../core/rng";
import type { UrOptions } from "./options";

/**
 * The Royal Game of Ur, two players. Each piece's position is its progress
 * along its owner's route:
 *   0        waiting off the board
 *   1..4     the owner's own row (private)
 *   5..12    the shared middle row (both players count the same squares)
 *   13..14   the owner's own row again (private)
 *   15       borne off (finished)
 * Rosettes are squares 4, 8 and 14. Dark (seat 0) plays the bottom row.
 */
export interface UrState {
  options: UrOptions;
  /** pieces[seat][i] = progress, see above. */
  pieces: number[][];
  toMove: 0 | 1;
  /** The roll for the player to move, or null while waiting for a roll. */
  roll: number | null;
  ply: number;
}

/** Move the piece standing on `from` by the roll (from -1 = no move, the turn passes). */
export interface UrMove {
  roll: number;
  from: number;
}

export const PLAYER_NAMES = ["Dark", "Light"] as const;
export const OFF = 15;
export const ROSETTES = [4, 8, 14];
export const MIDDLE = 8;
export const MAX_PLIES = 2000;
/** Chance of each roll of four two-sided dice: 0, 1, 2, 3, 4 marked sides up. */
export const ROLL_P = [1 / 16, 4 / 16, 6 / 16, 4 / 16, 1 / 16];

export const piecesOf = (o: UrOptions) => (o.fivePieces ? 5 : 7);
export const isShared = (p: number) => p >= 5 && p <= 12;
export const isRosette = (p: number) => ROSETTES.includes(p);

export function initialState(options: UrOptions): UrState {
  const k = piecesOf(options);
  return { options, pieces: [new Array(k).fill(0), new Array(k).fill(0)], toMove: 0, roll: null, ply: 0 };
}

export function customState(options: UrOptions, pieces: number[][], toMove: 0 | 1, roll: number | null): UrState {
  return { options, pieces: pieces.map((p) => p.slice()), toMove, roll, ply: 0 };
}

export function rollDice(rng: Rng): number {
  let n = 0;
  for (let i = 0; i < 4; i++) if (rng() < 0.5) n++;
  return n;
}

/** Where a piece on `from` would land with `roll`, or null if it cannot move. */
export function target(s: UrState, seat: number, from: number, roll: number): number | null {
  if (roll === 0 || from === OFF) return null;
  let to = from + roll;
  if (to > OFF) {
    if (s.options.exactExit) return null;
    to = OFF;
  }
  if (to === OFF) return OFF;
  if (s.pieces[seat].includes(to)) return null;
  if (isShared(to) && to === MIDDLE && s.options.safeRosette && s.pieces[1 - seat].includes(to)) return null;
  return to;
}

export function legalMoves(s: UrState): UrMove[] {
  if (s.roll === null || gameResult(s)) return [];
  const seat = s.toMove;
  const out: UrMove[] = [];
  const seen = new Set<number>();
  for (const from of s.pieces[seat]) {
    if (seen.has(from)) continue;
    seen.add(from);
    if (target(s, seat, from, s.roll) !== null) out.push({ roll: s.roll, from });
  }
  out.sort((a, b) => b.from - a.from);
  return out.length ? out : [{ roll: s.roll, from: -1 }];
}

export function applyMove(s: UrState, mv: UrMove): UrState {
  const seat = s.toMove;
  const foe = (1 - seat) as 0 | 1;
  if (mv.from < 0) return { ...s, toMove: foe, roll: null, ply: s.ply + 1 };
  const to = target(s, seat, mv.from, mv.roll);
  if (to === null) throw new Error(`Illegal Ur move ${mv.from}+${mv.roll}`);
  const pieces = s.pieces.map((p) => p.slice());
  pieces[seat][pieces[seat].indexOf(mv.from)] = to;
  if (isShared(to)) {
    const hit = pieces[foe].indexOf(to);
    if (hit >= 0) pieces[foe][hit] = 0;
  }
  const again = isRosette(to);
  return { ...s, pieces, toMove: again ? seat : foe, roll: null, ply: s.ply + 1 };
}

export function gameResult(s: UrState): GameResult | null {
  for (const seat of [0, 1] as const)
    if (s.pieces[seat].every((p) => p === OFF)) return { winner: seat, ruleId: "win", reason: `${PLAYER_NAMES[seat]} bore off every piece` };
  if (s.ply >= MAX_PLIES) return { winner: null, ruleId: "limit", reason: "the game hit the length limit" };
  return null;
}

export function moveNotation(mv: UrMove, s: UrState): string {
  if (mv.from < 0) return `${mv.roll}: no move`;
  const to = target(s, s.toMove, mv.from, mv.roll);
  const a = mv.from === 0 ? "in" : String(mv.from);
  const b = to === OFF ? "off" : String(to);
  return `${mv.roll}: ${a}→${b}`;
}

/** Squares left to travel for a seat. */
export function pipsLeft(s: UrState, seat: number): number {
  return s.pieces[seat].reduce((a, p) => a + (OFF - p), 0);
}

/** Chance that the opponent can hit the piece on `pos` with their next roll. */
export function hitChance(s: UrState, seat: number, pos: number): number {
  if (!isShared(pos) || (pos === MIDDLE && s.options.safeRosette)) return 0;
  const foe = 1 - seat;
  const dist = new Set<number>();
  for (const q of s.pieces[foe]) if (q < pos && pos - q <= 4) dist.add(pos - q);
  let p = 0;
  for (const d of dist) p += ROLL_P[d];
  return Math.min(1, p);
}

/**
 * Rough chance that `seat` wins, 0..1: the race count, minus what pieces in
 * danger may lose, plus a bonus for the middle rosette. Weights are guesses.
 */
export function winChance(s: UrState, seat: number): number {
  const r = gameResult(s);
  if (r) return r.winner === seat ? 1 : r.winner === null ? 0.5 : 0;
  const foe = 1 - seat;
  const exposure = (q: number) => s.pieces[q].reduce((a, p) => a + hitChance(s, q, p) * p, 0);
  const middle = (q: number) => (s.pieces[q].includes(MIDDLE) ? 3 : 0);
  const mine = pipsLeft(s, seat) + exposure(seat) - middle(seat);
  const theirs = pipsLeft(s, foe) + exposure(foe) - middle(foe);
  // On average a turn moves a piece two squares; the player to move is half a turn ahead.
  const tempo = s.toMove === seat ? 1 : -1;
  const scale = 3 + Math.sqrt(mine + theirs) * 0.9;
  return 1 / (1 + Math.exp(-(theirs - mine + tempo) / scale));
}

export function moveRuleIds(s: UrState, mv: UrMove): string[] {
  const ids = ["roll"];
  if (mv.from < 0) {
    ids.push(mv.roll === 0 ? "roll" : "move");
    return [...new Set(ids)];
  }
  const to = target(s, s.toMove, mv.from, mv.roll)!;
  ids.push(mv.from === 0 ? "enter" : "move");
  if (isShared(to) && s.pieces[1 - s.toMove].includes(to)) ids.push("capture");
  if (isRosette(to)) ids.push("rosette");
  if (to === OFF) ids.push("exit");
  return ids;
}

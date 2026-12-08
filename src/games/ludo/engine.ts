import type { GameResult } from "../../core/game";
import type { Rng } from "../../core/rng";
import type { LudoOptions } from "./options";

/**
 * Ludo on a 15x15 cross. The shared track has 52 squares, numbered clockwise.
 * Each token's position is its progress along its own route:
 *   -1        in the yard
 *   0..50     on the shared track (0 is the player's start square)
 *   51..55    in the player's home column
 *   56        home (finished)
 * Seats: 0 Red (bottom left), 1 Green (top left), 2 Yellow (top right),
 * 3 Blue (bottom right). Play goes clockwise: Red, Green, Yellow, Blue.
 */
export interface LudoState {
  options: LudoOptions;
  /** tokens[seat][i] = progress, see above. */
  tokens: number[][];
  toMove: number;
  /** The die for the player to move, or null while waiting for a roll. */
  die: number | null;
  /** Sixes the player to move has rolled in a row this turn. */
  sixes: number;
  ply: number;
}

/** Move one token by the die (token -1 = no legal move, the roll is lost). */
export interface LudoMove {
  die: number;
  token: number;
}

export const PLAYER_NAMES = ["Red", "Green", "Yellow", "Blue"] as const;
export const YARD = -1;
export const LAST_TRACK = 50;
export const HOME = 56;
export const TRACK_LEN = 52;
/** Track index of each seat's start square. */
export const START = [40, 1, 14, 27];
export const MAX_PLIES = 3000;

export function seatsOf(o: LudoOptions): number[] {
  return o.fourPlayers ? [0, 1, 2, 3] : [0, 2];
}

export function trackIndex(seat: number, progress: number): number {
  return (START[seat] + progress) % TRACK_LEN;
}

/** Star squares sit 8 squares past each start square. */
export function isStar(idx: number): boolean {
  return START.some((s) => (s + 8) % TRACK_LEN === idx);
}

export function isStart(idx: number): boolean {
  return START.includes(idx);
}

export function isSafe(o: LudoOptions, idx: number): boolean {
  return isStart(idx) || (o.safeStars && isStar(idx));
}

export function initialState(options: LudoOptions): LudoState {
  return { options, tokens: [0, 1, 2, 3].map(() => [YARD, YARD, YARD, YARD]), toMove: 0, die: null, sixes: 0, ply: 0 };
}

export function customState(options: LudoOptions, tokens: number[][], toMove: number, die: number | null): LudoState {
  return { options, tokens: tokens.map((t) => t.slice()), toMove, die, sixes: 0, ply: 0 };
}

/** Tokens of other seats on a track square: seat -> count. */
function othersAt(s: LudoState, seat: number, idx: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (const q of seatsOf(s.options)) {
    if (q === seat) continue;
    let n = 0;
    for (const p of s.tokens[q]) if (p >= 0 && p <= LAST_TRACK && trackIndex(q, p) === idx) n++;
    if (n > 0) out.push([q, n]);
  }
  return out;
}

function blockedBy(s: LudoState, seat: number, idx: number): boolean {
  return s.options.blocks && othersAt(s, seat, idx).some(([, n]) => n >= 2);
}

export interface StepInfo {
  from: number;
  to: number;
  /** Seats of tokens sent back to the yard. */
  captures: number[];
}

/** Where a token would go with this die, or null if it cannot move. */
export function tryMove(s: LudoState, seat: number, token: number, die: number): StepInfo | null {
  const from = s.tokens[seat][token];
  if (from === HOME) return null;
  if (from === YARD) {
    if (die !== 6) return null;
    const idx = START[seat];
    if (blockedBy(s, seat, idx)) return null;
    return { from, to: 0, captures: [] }; // start squares are safe: nobody is captured there
  }
  const to = from + die;
  if (to > HOME) return null; // home needs an exact roll
  if (s.options.blocks) {
    // Cannot pass or land on another colour's block on the shared track.
    for (let p = from + 1; p <= Math.min(to, LAST_TRACK); p++) if (blockedBy(s, seat, trackIndex(seat, p))) return null;
  }
  const captures: number[] = [];
  if (to <= LAST_TRACK) {
    const idx = trackIndex(seat, to);
    if (!isSafe(s.options, idx)) for (const [q, n] of othersAt(s, seat, idx)) for (let k = 0; k < n; k++) captures.push(q);
  }
  return { from, to, captures };
}

export interface LegalInfo {
  moves: LudoMove[];
}

export function legalMovesInfo(s: LudoState): LegalInfo {
  if (s.die === null) throw new Error("Roll the die first");
  const seat = s.toMove;
  const seen = new Set<number>();
  const moves: LudoMove[] = [];
  s.tokens[seat].forEach((p, t) => {
    if (seen.has(p)) return; // tokens on the same spot make the same move
    if (tryMove(s, seat, t, s.die!)) {
      seen.add(p);
      moves.push({ die: s.die!, token: t });
    }
  });
  if (moves.length === 0) moves.push({ die: s.die, token: -1 });
  return { moves };
}

function nextSeat(o: LudoOptions, seat: number): number {
  const seats = seatsOf(o);
  return seats[(seats.indexOf(seat) + 1) % seats.length];
}

/** Whether this move earns the same player another roll, and why. */
export function extraRoll(s: LudoState, move: LudoMove, info: StepInfo | null): "six" | "capture" | "home" | null {
  if (move.die === 6 && s.sixes < 2) return "six";
  if (s.options.bonusRolls && info && info.captures.length > 0) return "capture";
  if (s.options.bonusRolls && info && info.to === HOME) return "home";
  return null;
}

export function applyMove(s: LudoState, move: LudoMove): LudoState {
  const seat = s.toMove;
  const tokens = s.tokens.map((t) => t.slice());
  let info: StepInfo | null = null;
  if (move.token >= 0) {
    info = tryMove(s, seat, move.token, move.die);
    if (!info) throw new Error("Illegal move");
    tokens[seat][move.token] = info.to;
    if (info.captures.length) {
      const idx = trackIndex(seat, info.to);
      for (const q of seatsOf(s.options)) {
        if (q === seat) continue;
        tokens[q] = tokens[q].map((p) => (p >= 0 && p <= LAST_TRACK && trackIndex(q, p) === idx ? YARD : p));
      }
    }
  }
  const again = extraRoll(s, move, info);
  const sixes = move.die === 6 ? s.sixes + 1 : 0;
  const keep = again !== null && !(move.die === 6 && s.sixes >= 2);
  return {
    options: s.options,
    tokens,
    toMove: keep ? seat : nextSeat(s.options, seat),
    die: null,
    sixes: keep ? (again === "six" ? sixes : 0) : 0,
    ply: s.ply + 1,
  };
}

export function gameResult(s: LudoState): GameResult | null {
  for (const q of seatsOf(s.options)) {
    if (s.tokens[q].every((p) => p === HOME)) {
      return { winner: q, ruleId: "win", reason: `${PLAYER_NAMES[q]} brought all four tokens home first` };
    }
  }
  if (s.ply >= MAX_PLIES) return { winner: null, ruleId: "limit", reason: "the game hit our length limit" };
  return null;
}

export function moveNotation(m: LudoMove, s?: LudoState): string {
  if (m.token < 0) return "no move";
  const from = s ? s.tokens[s.toMove][m.token] : null;
  if (from === YARD) return `token ${m.token + 1} out`;
  return `token ${m.token + 1} +${m.die}`;
}

export function rollDie(rng: Rng): number {
  return 1 + Math.floor(rng() * 6);
}

/** Squares a token still has to travel. */
export function toGo(p: number): number {
  return p === YARD ? HOME + 1 : HOME - p;
}

/** Rival tokens that could land on track square idx with one die (1..6), as seat -> distance. */
export function attackers(s: LudoState, seat: number, idx: number): Array<{ seat: number; distance: number }> {
  const out: Array<{ seat: number; distance: number }> = [];
  if (isSafe(s.options, idx)) return out;
  for (const q of seatsOf(s.options)) {
    if (q === seat) continue;
    for (const p of s.tokens[q]) {
      if (p === YARD) {
        // A rival coming out lands on its start square, which is safe; it cannot capture.
        continue;
      }
      if (p > LAST_TRACK) continue;
      for (let d = 1; d <= 6; d++) {
        if (p + d <= LAST_TRACK && trackIndex(q, p + d) === idx) out.push({ seat: q, distance: d });
      }
    }
  }
  return out;
}

/** Rough strength of a seat's position: progress, minus tokens in danger. Weights are guesses. */
export function seatScore(s: LudoState, seat: number): number {
  let v = 0;
  for (const p of s.tokens[seat]) {
    if (p === YARD) continue;
    v += 8 + p; // being out is worth a lot early on
    if (p > LAST_TRACK) v += 6; // the home column is safe
    if (p === HOME) v += 8;
    if (p <= LAST_TRACK) {
      const idx = trackIndex(seat, p);
      const att = attackers(s, seat, idx);
      if (att.length) {
        const dists = new Set(att.map((a) => a.distance));
        v -= (Math.min(dists.size, 4) / 6) * (8 + p) * 0.9;
      } else if (isSafe(s.options, idx)) v += 1.5;
    }
  }
  return v;
}

/** Estimated chance to win for every seat (0..1, summing to 1), from position scores. */
export function winChances(s: LudoState): number[] {
  const r = gameResult(s);
  const seats = seatsOf(s.options);
  if (r) return [0, 1, 2, 3].map((q) => (r.winner === q ? 1 : r.winner === null && seats.includes(q) ? 1 / seats.length : 0));
  const exps = [0, 1, 2, 3].map((q) => (seats.includes(q) ? Math.exp(seatScore(s, q) / 70) : 0));
  const sum = exps.reduce((a, b) => a + b, 0);
  return exps.map((e) => e / sum);
}

/** How good a state is for `seat`: its own score against the strongest rival. */
export function relativeValue(s: LudoState, seat: number): number {
  const c = winChances(s);
  return c[seat];
}

import type { GameResult } from "../../core/game";
import { mulberry32 } from "../../core/rng";
import type { DominoOptions } from "./options";

/**
 * Two-player dominoes with a double-six set. Tiles are 0..27, each a pair
 * [a, b] with a <= b. The line of play keeps each tile's pips in the order
 * they face (left to right), so the open ends are the first tile's left pip
 * and the last tile's right pip. Seat 0 South, seat 1 North.
 */
export const TILES: Array<[number, number]> = [];
for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) TILES.push([a, b]);

export interface Placed {
  tile: number;
  left: number;
  right: number;
}

export interface DominoState {
  options: DominoOptions;
  seed: number;
  hand: number;
  hands: number[][];
  /** Tiles nobody holds: the boneyard in the draw game, sleeping tiles in the block game. */
  stock: number[];
  line: Placed[];
  toMove: 0 | 1;
  /** Passes in a row (two means the hand is blocked). */
  passes: number;
  /** Numbers each seat has shown it lacks (bit mask), from passing; cleared when it draws. */
  voids: number[];
  scores: number[];
  ply: number;
  /** The tile the opening player must lead with, in the first hand. */
  mustLead: number | null;
  /** Who led this hand. */
  leader: 0 | 1;
  /** How the previous hand ended (for the viewer). */
  lastHand: HandEnd | null;
}

export interface HandEnd {
  hand: number;
  winner: 0 | 1 | null;
  points: number;
  blocked: boolean;
  /** Pips left in each hand. */
  pips: number[];
}

export type DominoMove = { kind: "play"; tile: number; end: "L" | "R" } | { kind: "draw" } | { kind: "pass" };

export const PLAYER_NAMES = ["South", "North"] as const;
export const MAX_HANDS = 40;
export const pipsOf = (t: number) => TILES[t][0] + TILES[t][1];
export const isDouble = (t: number) => TILES[t][0] === TILES[t][1];
export const tileName = (t: number) => `${TILES[t][1]}-${TILES[t][0]}`;
export const handPips = (h: number[]) => h.reduce((a, t) => a + pipsOf(t), 0);
export const target = (o: DominoOptions) => (o.long ? 100 : 50);

function deal(seed: number, hand: number): number[] {
  const rng = mulberry32(seed * 7919 + hand * 104729 + 31);
  const deck = Array.from({ length: 28 }, (_, i) => i);
  for (let i = 27; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function startHand(options: DominoOptions, seed: number, hand: number, scores: number[], ply: number, leader: 0 | 1, lastHand: HandEnd | null): DominoState {
  const deck = deal(seed, hand);
  const hands = [deck.slice(0, 7).sort((a, b) => a - b), deck.slice(7, 14).sort((a, b) => a - b)];
  let mustLead: number | null = null;
  let toMove = leader;
  if (hand === 0) {
    // Highest double leads; with no double at all, the heaviest tile.
    const all = [...hands[0], ...hands[1]];
    const doubles = all.filter(isDouble);
    mustLead = doubles.length ? Math.max(...doubles) : all.reduce((a, b) => (pipsOf(b) > pipsOf(a) || (pipsOf(b) === pipsOf(a) && b > a) ? b : a));
    toMove = hands[0].includes(mustLead) ? 0 : 1;
  }
  return { options, seed, hand, hands, stock: deck.slice(14), line: [], toMove, passes: 0, voids: [0, 0], scores, ply, mustLead, leader: toMove, lastHand };
}

export function initialState(options: DominoOptions, seed = 1): DominoState {
  return startHand(options, seed, 0, [0, 0], 0, 0, null);
}

export function ends(s: DominoState): [number, number] | null {
  return s.line.length ? [s.line[0].left, s.line[s.line.length - 1].right] : null;
}

export function fits(s: DominoState, t: number): Array<"L" | "R"> {
  const e = ends(s);
  if (!e) return ["L"];
  const [a, b] = TILES[t];
  const out: Array<"L" | "R"> = [];
  if (a === e[0] || b === e[0]) out.push("L");
  if ((a === e[1] || b === e[1]) && !(e[0] === e[1] && out.length)) out.push("R");
  return out;
}

export function playable(s: DominoState, seat: number): number[] {
  return s.hands[seat].filter((t) => fits(s, t).length > 0);
}

export function legalMoves(s: DominoState): DominoMove[] {
  if (gameResult(s)) return [];
  if (s.line.length === 0) {
    if (s.mustLead !== null) return [{ kind: "play", tile: s.mustLead, end: "L" }];
    return s.hands[s.toMove].map((tile) => ({ kind: "play" as const, tile, end: "L" as const }));
  }
  const out: DominoMove[] = [];
  for (const t of s.hands[s.toMove]) for (const end of fits(s, t)) out.push({ kind: "play", tile: t, end });
  if (out.length) return out;
  if (s.options.draw && s.stock.length) return [{ kind: "draw" }];
  return [{ kind: "pass" }];
}

function endHand(s: DominoState, winner: 0 | 1 | null, blocked: boolean): DominoState {
  const pips = s.hands.map(handPips);
  let points = 0;
  if (winner !== null) points = blocked && s.options.allPips ? pips[0] + pips[1] : pips[1 - winner];
  const scores = s.scores.slice();
  if (winner !== null) scores[winner] += points;
  const lastHand: HandEnd = { hand: s.hand, winner, points, blocked, pips };
  const done = scores.some((x) => x >= target(s.options)) || s.hand + 1 >= MAX_HANDS;
  if (done) return { ...s, scores, lastHand, passes: blocked ? 2 : s.passes, ply: s.ply + 1, hands: s.hands };
  return startHand(s.options, s.seed, s.hand + 1, scores, s.ply + 1, winner ?? s.leader, lastHand);
}

/** The line of play after placing a tile. */
export function placeOnLine(s: DominoState, mv: { tile: number; end: "L" | "R" }): Placed[] {
  const [a, b] = TILES[mv.tile];
  const line = s.line.slice();
  const e = ends(s);
  if (!e) line.push({ tile: mv.tile, left: a, right: b });
  else if (mv.end === "L") line.unshift({ tile: mv.tile, left: b === e[0] ? a : b, right: e[0] });
  else line.push({ tile: mv.tile, left: e[1], right: a === e[1] ? b : a });
  return line;
}

export function applyMove(s: DominoState, mv: DominoMove): DominoState {
  const p = s.toMove;
  const foe = (1 - p) as 0 | 1;
  if (mv.kind === "draw") {
    const hands = s.hands.map((h) => h.slice());
    hands[p].push(s.stock[0]);
    hands[p].sort((a, b) => a - b);
    const voids = s.voids.slice();
    voids[p] = 0;
    return { ...s, hands, stock: s.stock.slice(1), voids, ply: s.ply + 1 };
  }
  if (mv.kind === "pass") {
    const e = ends(s)!;
    const voids = s.voids.slice();
    voids[p] |= (1 << e[0]) | (1 << e[1]);
    const t = { ...s, voids, passes: s.passes + 1, toMove: foe, ply: s.ply };
    if (t.passes >= 2) {
      const pips = s.hands.map(handPips);
      const w = pips[0] < pips[1] ? 0 : pips[1] < pips[0] ? 1 : null;
      return endHand(t, w, true);
    }
    return { ...t, ply: s.ply + 1 };
  }
  const line = placeOnLine(s, mv);
  const hands = s.hands.map((h) => h.slice());
  hands[p] = hands[p].filter((t) => t !== mv.tile);
  const t: DominoState = { ...s, hands, line, passes: 0, toMove: foe, mustLead: null, ply: s.ply };
  if (hands[p].length === 0) return endHand(t, p, false);
  return { ...t, ply: s.ply + 1 };
}

export function gameResult(s: DominoState): GameResult | null {
  const goal = target(s.options);
  const [a, b] = s.scores;
  if (a >= goal || b >= goal) {
    const w = a > b ? 0 : 1;
    return { winner: w, ruleId: "match", reason: `${PLAYER_NAMES[w]} reached ${goal} points first, ${Math.max(a, b)} to ${Math.min(a, b)}` };
  }
  if (s.lastHand && s.lastHand.hand + 1 >= MAX_HANDS) {
    const w = a === b ? null : a > b ? 0 : 1;
    return { winner: w, ruleId: "limit", reason: "the match hit the length limit" };
  }
  return null;
}

export function moveNotation(mv: DominoMove): string {
  if (mv.kind === "draw") return "draw";
  if (mv.kind === "pass") return "pass";
  return `${tileName(mv.tile)}${mv.end === "R" ? " right" : " left"}`;
}

export function moveRuleIds(s: DominoState, mv: DominoMove): string[] {
  if (mv.kind === "draw") return ["stuck"];
  if (mv.kind === "pass") {
    const ids = ["stuck"];
    if (s.passes >= 1) ids.push("blocked", "scoring");
    return ids;
  }
  const ids = s.line.length === 0 ? (s.hand === 0 ? ["deal", "lead"] : ["lead"]) : ["play"];
  if (s.hands[s.toMove].length === 1) ids.push("domino", "scoring");
  return ids;
}

/** Rough chance that `seat` wins the match from the scores alone (weights are guesses). */
export function matchChance(s: DominoState, seat: number): number {
  const r = gameResult(s);
  if (r) return r.winner === seat ? 1 : r.winner === null ? 0.5 : 0;
  const goal = target(s.options);
  const diff = s.scores[seat] - s.scores[1 - seat];
  return 1 / (1 + Math.exp(-diff / (goal * 0.28 + 4)));
}

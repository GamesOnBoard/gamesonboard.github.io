import type { GameResult, PlayerId } from "../../core/game";
import type { DiceEngine } from "../../bots/lookahead";
import type { Rng } from "../../core/rng";
import type { BackgammonOptions } from "./options";

/**
 * Board: `points[i]` for i = 1..24 holds Dark checkers as positive counts and
 * Light checkers as negative counts (index 0 and 25 are unused).
 *
 * Dark moves from 24 down to 1 and bears off below 1; Light moves the other
 * way. Each player counts points from their own side: a player's point k is
 * absolute index k for Dark and 25 - k for Light. In a player's own numbers,
 * the bar is 25 and "off" is 0, so every move goes from a higher number to a
 * lower one.
 */
export interface BackgammonState {
  options: BackgammonOptions;
  points: number[];
  bar: [number, number];
  off: [number, number];
  toMove: PlayerId;
  /** The roll the player to move must play, or null while waiting for a roll. */
  dice: number[] | null;
  ply: number;
}

/** One checker moving one die, in the mover's own point numbers (25 = bar, 0 = off). */
export interface BackgammonStep {
  from: number;
  to: number;
  die: number;
  hit: boolean;
}

/** A whole turn: every die played, in order. Empty steps means no legal play. */
export interface BackgammonMove {
  dice: number[];
  steps: BackgammonStep[];
}

export const PLAYER_NAMES = ["Dark", "Light"] as const;
export const BAR = 25;
export const OFF = 0;

/** Hard cap so simulated games always end (guess, never reached in testing). */
export const MAX_PLIES = 600;

export function checkersPerSide(o: BackgammonOptions): number {
  return o.shortGame ? 3 : 15;
}

/** Absolute board index of player p's own point k (1..24). */
export function abs(p: PlayerId, k: number): number {
  return p === 0 ? k : 25 - k;
}

/** Checkers player p has on their own point k (1..24). */
export function ownAt(s: BackgammonState, p: PlayerId, k: number): number {
  const v = s.points[abs(p, k)];
  return p === 0 ? Math.max(v, 0) : Math.max(-v, 0);
}

/** Opposing checkers on player p's own point k (1..24). */
export function foeAt(s: BackgammonState, p: PlayerId, k: number): number {
  const v = s.points[abs(p, k)];
  return p === 0 ? Math.max(-v, 0) : Math.max(v, 0);
}

export function initialState(
  options: BackgammonOptions,
  toMove: PlayerId = 0,
  dice: number[] | null = null,
): BackgammonState {
  const points = new Array(26).fill(0);
  const layout: Array<[number, number]> = options.shortGame
    ? [
        [24, 1],
        [23, 1],
        [22, 1],
      ]
    : [
        [24, 2],
        [13, 5],
        [8, 3],
        [6, 5],
      ];
  for (const [k, n] of layout) {
    points[abs(0, k)] += n;
    points[abs(1, k)] -= n;
  }
  return { options, points, bar: [0, 0], off: [0, 0], toMove, dice, ply: 0 };
}

/** Build a position for tests: own point numbers for each side. */
export function customState(
  options: BackgammonOptions,
  dark: Record<number, number>,
  light: Record<number, number>,
  toMove: PlayerId,
  dice: number[] | null,
  extra: { bar?: [number, number]; off?: [number, number] } = {},
): BackgammonState {
  const points = new Array(26).fill(0);
  for (const [k, n] of Object.entries(dark)) points[abs(0, Number(k))] += n;
  for (const [k, n] of Object.entries(light)) points[abs(1, Number(k))] -= n;
  return { options, points, bar: extra.bar ?? [0, 0], off: extra.off ?? [0, 0], toMove, dice, ply: 0 };
}

/** Roll the opening: each side rolls one die, re-rolling ties; the higher die moves first with both. */
export function openingRoll(rng: Rng): { first: PlayerId; dice: number[] } {
  for (;;) {
    const a = rollDie(rng);
    const b = rollDie(rng);
    if (a !== b) return { first: a > b ? 0 : 1, dice: [a, b] };
  }
}

export function rollDie(rng: Rng): number {
  return 1 + Math.floor(rng() * 6);
}

export function rollDice(rng: Rng): number[] {
  return [rollDie(rng), rollDie(rng)];
}

/** The dice a roll lets you play: four of the same for doubles. */
export function diceToPlay(dice: number[]): number[] {
  return dice[0] === dice[1] ? [dice[0], dice[0], dice[0], dice[0]] : [dice[0], dice[1]];
}

function allHome(s: BackgammonState, p: PlayerId): boolean {
  if (s.bar[p] > 0) return false;
  for (let k = 7; k <= 24; k++) if (ownAt(s, p, k) > 0) return false;
  return true;
}

/** Highest own point number holding a checker (25 if on the bar, 0 if none). */
function highestChecker(s: BackgammonState, p: PlayerId): number {
  if (s.bar[p] > 0) return 25;
  for (let k = 24; k >= 1; k--) if (ownAt(s, p, k) > 0) return k;
  return 0;
}

/** Every legal single-checker step for one die. */
export function singleSteps(s: BackgammonState, p: PlayerId, die: number): BackgammonStep[] {
  const out: BackgammonStep[] = [];
  const canLand = (k: number) => foeAt(s, p, k) <= 1;
  if (s.bar[p] > 0) {
    const k = 25 - die;
    if (canLand(k)) out.push({ from: BAR, to: k, die, hit: foeAt(s, p, k) === 1 });
    return out;
  }
  const home = allHome(s, p);
  const top = home ? highestChecker(s, p) : 0;
  for (let k = 24; k >= 1; k--) {
    if (ownAt(s, p, k) === 0) continue;
    const t = k - die;
    if (t >= 1) {
      if (canLand(t)) out.push({ from: k, to: t, die, hit: foeAt(s, p, t) === 1 });
    } else if (home && (t === 0 || k === top)) {
      // Exact roll bears off; a larger die bears off from the highest point only.
      out.push({ from: k, to: OFF, die, hit: false });
    }
  }
  return out;
}

/** Apply one step for player p. Returns a new state; does not change whose turn it is. */
export function applyStep(s: BackgammonState, p: PlayerId, step: BackgammonStep): BackgammonState {
  const points = s.points.slice();
  const bar: [number, number] = [s.bar[0], s.bar[1]];
  const off: [number, number] = [s.off[0], s.off[1]];
  const sign = p === 0 ? 1 : -1;
  if (step.from === BAR) bar[p]--;
  else points[abs(p, step.from)] -= sign;
  if (step.to === OFF) off[p]++;
  else {
    const i = abs(p, step.to);
    if (step.hit) {
      points[i] = 0;
      bar[1 - p]++;
    }
    points[i] += sign;
  }
  return { ...s, points, bar, off };
}

function positionKey(s: BackgammonState): string {
  return s.points.join(",") + "|" + s.bar.join(",") + "|" + s.off.join(",");
}

export interface LegalInfo {
  moves: BackgammonMove[];
  /** The most dice any legal play uses. */
  maxDice: number;
  /** Some plays were ruled out because they used fewer dice than possible. */
  bothDiceRuleApplied: boolean;
  /** Only one die could be played, and the rule forced the larger one. */
  largerDieRuleApplied: boolean;
}

/**
 * All legal whole-turn plays. Plays that end in the same position count as
 * one move.
 */
export function legalMovesInfo(s: BackgammonState): LegalInfo {
  if (!s.dice) throw new Error("Roll the dice first");
  const p = s.toMove;
  const dice = s.dice;
  const pool = diceToPlay(dice);
  const finals = new Map<string, BackgammonStep[]>();
  const partials = new Map<string, BackgammonStep[]>();
  const seen = new Set<string>();

  const walk = (st: BackgammonState, left: number[], steps: BackgammonStep[]) => {
    const key = positionKey(st) + "#" + left.join("");
    if (seen.has(key)) return;
    seen.add(key);
    let moved = false;
    const tried = new Set<number>();
    for (let i = 0; i < left.length; i++) {
      const die = left[i];
      if (tried.has(die)) continue;
      tried.add(die);
      const rest = left.slice(0, i).concat(left.slice(i + 1));
      for (const step of singleSteps(st, p, die)) {
        moved = true;
        const next = applyStep(st, p, step);
        const path = steps.concat(step);
        const k = positionKey(next);
        if (!partials.has(k) || partials.get(k)!.length < path.length) partials.set(k, path);
        if (next.off[p] === checkersPerSide(s.options)) {
          if (!finals.has(k)) finals.set(k, path);
          continue;
        }
        walk(next, rest, path);
      }
    }
    if (!moved && steps.length > 0) {
      const k = positionKey(st);
      if (!finals.has(k)) finals.set(k, steps);
    }
  };
  walk(s, pool, []);

  let plays = [...finals.values()];
  if (plays.length === 0) return { moves: [{ dice, steps: [] }], maxDice: 0, bothDiceRuleApplied: false, largerDieRuleApplied: false };

  const maxDice = Math.max(...plays.map((x) => x.length));
  let bothDiceRuleApplied = false;
  let largerDieRuleApplied = false;
  if (s.options.mustUseBothDice) {
    const full = plays.filter((x) => x.length === maxDice);
    bothDiceRuleApplied = full.length < plays.length;
    plays = full;
    if (maxDice === 1 && dice[0] !== dice[1]) {
      const big = Math.max(dice[0], dice[1]);
      const withBig = plays.filter((x) => x[0].die === big);
      if (withBig.length > 0 && withBig.length < plays.length) {
        largerDieRuleApplied = true;
        plays = withBig;
      }
    }
  } else {
    // Any non-empty part of the roll may be played.
    plays = [...partials.values()];
  }
  return { moves: plays.map((steps) => ({ dice, steps })), maxDice, bothDiceRuleApplied, largerDieRuleApplied };
}

export function applyMove(s: BackgammonState, move: BackgammonMove): BackgammonState {
  let st = s;
  for (const step of move.steps) st = applyStep(st, s.toMove, step);
  return { ...st, toMove: (1 - s.toMove) as PlayerId, dice: null, ply: s.ply + 1 };
}

/** Pip count: total points player p still has to move to bear everything off. */
export function pipCount(s: BackgammonState, p: PlayerId): number {
  let total = s.bar[p] * 25;
  for (let k = 1; k <= 24; k++) total += ownAt(s, p, k) * k;
  return total;
}

/** True once the two sides have passed each other: no more hitting is possible. */
export function isRace(s: BackgammonState): boolean {
  if (s.bar[0] > 0 || s.bar[1] > 0) return false;
  let darkBack = 0; // highest absolute index with a Dark checker
  let lightBack = 25; // lowest absolute index with a Light checker
  for (let i = 1; i <= 24; i++) {
    if (s.points[i] > 0) darkBack = i;
  }
  for (let i = 24; i >= 1; i--) {
    if (s.points[i] < 0) lightBack = i;
  }
  return darkBack < lightBack;
}

export function gameResult(s: BackgammonState): GameResult | null {
  const n = checkersPerSide(s.options);
  for (const p of [0, 1] as const) {
    if (s.off[p] < n) continue;
    const loser = (1 - p) as PlayerId;
    const name = PLAYER_NAMES[p];
    const other = PLAYER_NAMES[loser];
    if (s.options.countGammons && s.off[loser] === 0) {
      // Backgammon: the loser still has a checker on the bar or in the winner's home board.
      let deep = s.bar[loser] > 0;
      for (let k = 19; k <= 24; k++) if (ownAt(s, loser, k) > 0) deep = true;
      if (deep) {
        return { winner: p, ruleId: "win.gammon", reason: `${name} bore off every checker while ${other} still had one in ${name}'s home board or on the bar: a backgammon, worth 3 points` };
      }
      return { winner: p, ruleId: "win.gammon", reason: `${name} bore off every checker before ${other} bore off any: a gammon, worth 2 points` };
    }
    return { winner: p, ruleId: "goal", reason: `${name} bore off all ${n} checkers first` };
  }
  if (s.ply >= MAX_PLIES) return { winner: null, ruleId: "limit", reason: "the game hit our length limit" };
  return null;
}

/** Notation in the mover's own numbers, e.g. "13/7 8/7*" or "bar/22 6/off". */
export function moveNotation(move: BackgammonMove): string {
  if (move.steps.length === 0) return "no move";
  const name = (k: number) => (k === BAR ? "bar" : k === OFF ? "off" : String(k));
  // Join steps of the same checker (13/8/5 is written 13/5) when nothing was hit on the way.
  const chains: Array<{ from: number; to: number; hits: number[] }> = [];
  for (const st of move.steps) {
    const c = chains.find((x) => x.to === st.from && x.to !== OFF && x.hits.length === 0);
    if (c) {
      c.to = st.to;
      if (st.hit) c.hits.push(st.to);
    } else chains.push({ from: st.from, to: st.to, hits: st.hit ? [st.to] : [] });
  }
  return chains
    .sort((a, b) => b.from - a.from || b.to - a.to)
    .map((c) => `${name(c.from)}/${name(c.to)}${c.hits.length ? "*" : ""}`)
    .join(" ");
}

export function diceText(dice: number[]): string {
  return `${Math.max(dice[0], dice[1])}-${Math.min(dice[0], dice[1])}`;
}

/** Rule ids a move relies on. */
export function moveRuleIds(s: BackgammonState, move: BackgammonMove, info: LegalInfo): string[] {
  const ids = ["move.dice"];
  if (move.dice[0] === move.dice[1]) ids.push("move.doubles");
  if (move.steps.length === 0) ids.push("move.blocked");
  if (move.steps.some((x) => x.hit)) ids.push("hit");
  if (move.steps.some((x) => x.from === BAR)) ids.push("bar");
  if (move.steps.some((x) => x.to === OFF)) ids.push("bearoff");
  if (info.bothDiceRuleApplied || info.largerDieRuleApplied) ids.push("use.both");
  if (s.ply === 0) ids.splice(0, 0, "opening");
  return ids;
}

// ---------- bot support ----------

const LOGISTIC = (z: number) => 1 / (1 + Math.exp(-z));

/** Rough count of the 36 rolls that hit a blot at distance d (direct and simple combination shots). */
const SHOTS_AT = [0, 11, 12, 14, 15, 15, 17, 6, 6, 5, 3, 2, 3];

/** How much making each of your own points is worth (first guesses: home points and the 7 point matter most). */
const POINT_VALUE = [0, 0.25, 0.45, 0.7, 0.95, 1.1, 0.95, 0.85, 0.5, 0.3, 0.15, 0.1, 0.05, 0.15, 0, 0, 0, 0, 0.2, 0.35, 0.55, 0.5, 0.3, 0.2, 0.1];

/**
 * Risk from player p's blots: for each blot, the share of rolls that hit it
 * times how much ground a hit would cost. Ignores blocking points, so it is
 * a rough guide; the packet's shot count is exact.
 */
function blotRisk(s: BackgammonState, p: PlayerId): number {
  const foe = (1 - p) as PlayerId;
  let risk = 0;
  for (let k = 1; k <= 24; k++) {
    if (ownAt(s, p, k) !== 1) continue;
    // Foes move upward in p's numbers: they hit point k from lower points, or from the bar (like point 0).
    let shots = 0;
    const seen: number[] = [];
    if (s.bar[foe] > 0) seen.push(k); // a checker on the bar enters on p's point equal to the die
    for (let j = Math.max(1, k - 12); j < k; j++) if (foeAt(s, p, j) > 0) seen.push(k - j);
    for (const d of seen) if (d >= 1 && d <= 12) shots = Math.max(shots, SHOTS_AT[d]) + 0.25 * Math.min(SHOTS_AT[d], 6);
    shots = Math.min(shots, 30);
    const cost = (25 - k) / 24; // ground lost if hit, 0..1
    const v = (shots / 36) * (0.35 + cost);
    risk += v;
  }
  return risk;
}

/** Value of player p's made points, plus a bonus for long runs of them (primes). */
function structure(s: BackgammonState, p: PlayerId): number {
  let v = 0;
  let run = 0;
  let best = 0;
  for (let k = 1; k <= 24; k++) {
    if (ownAt(s, p, k) >= 2) {
      v += POINT_VALUE[k];
      best = Math.max(best, ++run);
    } else run = 0;
  }
  return v + (best >= 3 ? (best - 2) * 0.45 : 0);
}

/** Player p's checkers still stuck in the opponent's home board, weighted by how strong that board is. */
function trapped(s: BackgammonState, p: PlayerId): number {
  const foe = (1 - p) as PlayerId;
  let wall = 0;
  for (let k = 1; k <= 12; k++) if (ownAt(s, foe, k) >= 2) wall++;
  let back = s.bar[p];
  for (let k = 19; k <= 24; k++) back += ownAt(s, p, k);
  return back * (wall / 12);
}

function homePoints(s: BackgammonState, p: PlayerId): number {
  let n = 0;
  for (let k = 1; k <= 6; k++) if (ownAt(s, p, k) >= 2) n++;
  return n;
}

/**
 * Rough chance that `player` wins, 0..1, from pip counts and a few classic
 * features. Weights are first guesses, to tune.
 */
export function heuristic(s: BackgammonState, player: PlayerId): number {
  const r = gameResult(s);
  if (r) return r.winner === null ? 0.5 : r.winner === player ? 1 : 0;
  const foe = (1 - player) as PlayerId;
  const n = checkersPerSide(s.options);
  const pipP = pipCount(s, player);
  const pipO = pipCount(s, foe);
  // Being on roll is worth about 4 pips.
  const roll = s.toMove === player ? 4 : -4;
  if (isRace(s)) {
    const avg = (pipP + pipO) / 2;
    return LOGISTIC(((pipO - pipP + roll) / (2 + 0.07 * avg)) * 1.1);
  }
  const scale = 15 / n;
  const z =
    0.02 * (pipO - pipP + roll) +
    0.32 * (structure(s, player) - structure(s, foe)) +
    1.1 * (blotRisk(s, foe) - blotRisk(s, player)) * (s.toMove === foe ? 0.6 : 1) * (1 + 0.12 * homePoints(s, s.toMove === foe ? foe : player)) +
    scale * 0.18 * (s.bar[foe] * (0.4 + 0.25 * homePoints(s, player)) - s.bar[player] * (0.4 + 0.25 * homePoints(s, foe))) +
    0.25 * (trapped(s, foe) - trapped(s, player)) +
    0.04 * (s.off[player] - s.off[foe]);
  return LOGISTIC(z);
}

/**
 * Fast play for rollouts: plays the dice one at a time, picking the best
 * single step by a quick local score with a little randomness. It only feeds
 * the bots' estimates, never the recorded games.
 */
export function quickTurn(s: BackgammonState, rng: Rng): BackgammonState {
  const p = s.toMove;
  let st = s;
  let pool = diceToPlay(s.dice!);
  if (pool.length === 2 && pool[0] < pool[1]) pool = [pool[1], pool[0]];
  for (const die of pool) {
    const steps = singleSteps(st, p, die);
    if (steps.length === 0) continue;
    let best = steps[0];
    let bestScore = -Infinity;
    for (const x of steps) {
      let sc = rng() * 1.2;
      if (x.hit) sc += 2.5 + (24 - x.to) * 0.05;
      if (x.to === OFF) sc += 2;
      else {
        const here = ownAt(st, p, x.to);
        if (here === 1) sc += 1.5 + POINT_VALUE[x.to];
        else if (here === 0 && x.to > 6) sc -= 0.6;
        else if (here === 0) sc -= 1;
      }
      if (x.from !== BAR && ownAt(st, p, x.from) === 2) sc -= 0.8;
      if (x.from >= 19) sc += 0.3; // get back checkers moving
      if (sc > bestScore) {
        bestScore = sc;
        best = x;
      }
    }
    st = applyStep(st, p, best);
    if (st.off[p] === checkersPerSide(s.options)) break;
  }
  return { ...st, toMove: (1 - p) as PlayerId, dice: null, ply: s.ply + 1 };
}

const ROLLS: Array<{ dice: number[]; p: number }> = [];
for (let a = 1; a <= 6; a++) for (let b = a; b <= 6; b++) ROLLS.push({ dice: [a, b], p: a === b ? 1 / 36 : 2 / 36 });

export const backgammonEngine: DiceEngine<BackgammonState, BackgammonMove> = {
  gameId: "backgammon",
  currentPlayer: (s) => s.toMove,
  legalMoves: (s) => (gameResult(s) ? [] : legalMovesInfo(s).moves),
  apply: applyMove,
  result: gameResult,
  moveKey: (m) => m.steps.map((x) => `${x.from}/${x.to}${x.hit ? "*" : ""}`).join(" "),
  ruleIds: (s, m) => moveRuleIds(s, m, legalMovesInfo(s)),
  heuristic,
  needsRoll: (s) => s.dice === null,
  roll: (s, rng) => ({ ...s, dice: rollDice(rng) }),
  quickTurn,
  rolls: () => ROLLS,
  withDice: (s, dice) => ({ ...s, dice }),
};

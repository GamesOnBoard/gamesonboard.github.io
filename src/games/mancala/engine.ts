import type { GameEngine, GameResult, PlayerId } from "../../core/game";
import type { MancalaOptions } from "./options";

/**
 * 14 places, counter-clockwise: Dark's pits 0-5 (bottom row, left to right),
 * Dark's store 6 (right end), Light's pits 7-12 (top row, right to left),
 * Light's store 13 (left end). In Oware the stores only hold captured seeds.
 * Pits are named from each player's own left: D1-D6 for Dark, L1-L6 for Light.
 */
export interface MancalaState {
  options: MancalaOptions;
  pits: number[];
  toMove: PlayerId;
  ply: number;
}

export interface MancalaMove {
  pit: number;
}

export const PLAYER_NAMES = ["Dark", "Light"] as const;
export const STORE = [6, 13] as const;
export const MAX_PLIES = 300;

export const pitsOf = (p: PlayerId) => (p === 0 ? [0, 1, 2, 3, 4, 5] : [7, 8, 9, 10, 11, 12]);
export const ownerOf = (i: number): PlayerId => (i <= 6 ? 0 : 1);
export const opposite = (i: number) => 12 - i;

export function pitName(i: number): string {
  if (i === 6) return "Dark's store";
  if (i === 13) return "Light's store";
  return i < 6 ? `D${i + 1}` : `L${i - 6}`;
}

export function parsePit(name: string): number {
  const k = Number(name.slice(1));
  return name[0] === "D" ? k - 1 : k + 6;
}

export function initialState(options: MancalaOptions): MancalaState {
  const pits = new Array(14).fill(options.seeds);
  pits[6] = 0;
  pits[13] = 0;
  return { options, pits, toMove: 0, ply: 0 };
}

export function customState(options: MancalaOptions, pits: number[], toMove: PlayerId): MancalaState {
  return { options, pits: pits.slice(), toMove, ply: 10 };
}

export const sideSeeds = (s: { pits: number[] }, p: PlayerId) => pitsOf(p).reduce((a, i) => a + s.pits[i], 0);
export const totalSeeds = (o: MancalaOptions) => o.seeds * 12;

/** What happens when a pit is sown. */
export interface SowInfo {
  pits: number[];
  last: number;
  /** Pits passed over because they were the starting pit (Oware, 12+ seeds). */
  skippedOrigin: boolean;
  extraTurn: boolean;
  captured: number;
  /** Pits emptied by the capture (not counting the mover's own landing seed). */
  capturedFrom: number[];
  /** Oware: a capture was cancelled because it would have taken every seed. */
  grandSlam: boolean;
}

export function sow(s: MancalaState, pit: number): SowInfo {
  const o = s.options;
  const p = s.toMove;
  const pits = s.pits.slice();
  let seeds = pits[pit];
  pits[pit] = 0;
  let i = pit;
  let skippedOrigin = false;
  while (seeds > 0) {
    i = (i + 1) % 14;
    if (i === STORE[1 - p]) continue;
    if (o.oware && (i === 6 || i === 13)) continue;
    if (o.oware && i === pit) {
      skippedOrigin = true;
      continue;
    }
    pits[i]++;
    seeds--;
  }
  const info: SowInfo = { pits, last: i, skippedOrigin, extraTurn: false, captured: 0, capturedFrom: [], grandSlam: false };
  if (o.oware) {
    if (ownerOf(i) !== p && i !== 6 && i !== 13) {
      const take: number[] = [];
      for (let j = i; j >= 0 && ownerOf(j) !== p && j !== 6 && j !== 13 && (pits[j] === 2 || pits[j] === 3); j--) take.push(j);
      if (take.length) {
        const foeLeft = pitsOf((1 - p) as PlayerId).filter((x) => !take.includes(x)).reduce((a, x) => a + pits[x], 0);
        if (foeLeft === 0) info.grandSlam = true;
        else {
          for (const j of take) {
            info.captured += pits[j];
            pits[STORE[p]] += pits[j];
            pits[j] = 0;
          }
          info.capturedFrom = take;
        }
      }
    }
  } else {
    if (i === STORE[p]) info.extraTurn = o.extraTurn;
    else if (ownerOf(i) === p && i !== 6 && pits[i] === 1 && (pits[opposite(i)] > 0 || o.emptyCapture)) {
      const opp = opposite(i);
      info.captured = pits[opp] + 1;
      info.capturedFrom = pits[opp] > 0 ? [opp] : [];
      pits[STORE[p]] += pits[opp] + 1;
      pits[opp] = 0;
      pits[i] = 0;
    }
  }
  return info;
}

/** Oware: pits that may be played (must feed an opponent with no seeds, if possible). */
export function playablePits(s: MancalaState): { pits: number[]; mustFeed: boolean } {
  const p = s.toMove;
  const mine = pitsOf(p).filter((i) => s.pits[i] > 0);
  if (!s.options.oware || sideSeeds(s, (1 - p) as PlayerId) > 0) return { pits: mine, mustFeed: false };
  const feeding = mine.filter((i) => sideSeeds({ pits: sow(s, i).pits }, (1 - p) as PlayerId) > 0);
  return { pits: feeding, mustFeed: true };
}

/** Final score: store plus seeds still on your side (they go to you at the end). */
export function finalScores(s: MancalaState): [number, number] {
  return [s.pits[6] + sideSeeds(s, 0), s.pits[13] + sideSeeds(s, 1)];
}

export function gameResult(s: MancalaState): GameResult | null {
  const o = s.options;
  const half = totalSeeds(o) / 2;
  const name = (p: PlayerId) => PLAYER_NAMES[p];
  const verdict = (ruleId: string, why: string, a: number, b: number): GameResult => {
    if (a === b) return { winner: null, ruleId, reason: `${why}, and it is level at ${a} seeds each` };
    const w: PlayerId = a > b ? 0 : 1;
    return { winner: w, ruleId, reason: `${why}: ${name(w)} has ${Math.max(a, b)} seeds to ${Math.min(a, b)}` };
  };
  if (o.oware) {
    for (const p of [0, 1] as const) {
      if (s.pits[STORE[p]] > half) return { winner: p, ruleId: "end", reason: `${name(p)} has captured ${s.pits[STORE[p]]} seeds, more than half` };
    }
    if (s.pits[6] === half && s.pits[13] === half) return { winner: null, ruleId: "end", reason: `both players have captured ${half} seeds` };
    if (playablePits(s).pits.length === 0) {
      const [a, b] = finalScores(s);
      const why = sideSeeds(s, s.toMove) === 0
        ? `${name(s.toMove)} has no seeds to sow, so ${name((1 - s.toMove) as PlayerId)} keeps the seeds on their side`
        : `${name(s.toMove)} cannot give ${name((1 - s.toMove) as PlayerId)} any seeds, so each side keeps its own`;
      return verdict("end", why, a, b);
    }
  } else if (sideSeeds(s, 0) === 0 || sideSeeds(s, 1) === 0) {
    const empty: PlayerId = sideSeeds(s, 0) === 0 ? 0 : 1;
    const [a, b] = finalScores(s);
    return verdict("end", `${name(empty)}'s pits are empty, so ${name((1 - empty) as PlayerId)} collects what is left`, a, b);
  }
  if (s.ply >= MAX_PLIES) {
    const [a, b] = finalScores(s);
    return verdict("end", "the game hit the length limit and each side keeps its own seeds", a, b);
  }
  return null;
}

export function legalMoves(s: MancalaState): MancalaMove[] {
  if (gameResult(s)) return [];
  return playablePits(s).pits.map((pit) => ({ pit }));
}

export function applyMove(s: MancalaState, mv: MancalaMove): MancalaState {
  const info = sow(s, mv.pit);
  return { options: s.options, pits: info.pits, toMove: info.extraTurn ? s.toMove : ((1 - s.toMove) as PlayerId), ply: s.ply + 1 };
}

export function moveNotation(mv: MancalaMove): string {
  return pitName(mv.pit);
}

export function moveRuleIds(s: MancalaState, mv: MancalaMove): string[] {
  const info = sow(s, mv.pit);
  const ids = ["sow"];
  if (s.ply === 0) ids.unshift("setup");
  if (!s.options.oware && info.last !== mv.pit && (info.last === 6 || info.last === 13 || ownerOf(info.last) !== ownerOf(mv.pit))) ids.push("store");
  if (info.extraTurn) ids.push("extra");
  if (info.captured || info.grandSlam) ids.push("capture");
  if (info.grandSlam) ids.push("grandslam");
  if (s.options.oware && playablePits(s).mustFeed) ids.push("feed");
  return ids;
}

/** Rough chance that `player` wins, 0..1. Weights are first guesses, to tune. */
export function heuristic(s: MancalaState, player: PlayerId): number {
  const foe = (1 - player) as PlayerId;
  const z = (0.3 * (s.pits[STORE[player]] - s.pits[STORE[foe]]) + 0.06 * (sideSeeds(s, player) - sideSeeds(s, foe))) * (24 / totalSeeds(s.options));
  return 1 / (1 + Math.exp(-z));
}

export const mancalaEngine: GameEngine<MancalaState, MancalaMove> = {
  gameId: "mancala",
  currentPlayer: (s) => s.toMove,
  legalMoves,
  apply: applyMove,
  result: gameResult,
  moveKey: moveNotation,
  ruleIds: moveRuleIds,
  heuristic,
};

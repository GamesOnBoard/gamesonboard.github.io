import type { PlayerId } from "../../core/game";
import { measure, numWord, whyNotWith, type Fact, type WhyRules } from "../../core/why-not";
import type { SearchResult } from "../../bots/mcts";
import { insightText, count, possessive } from "../../core/insight";
import {
  basePacketNumbers,
  checkNumbers,
  list,
  smartLines,
  type BasePacket,
  type MoveText,
  type StrategyTag,
} from "../../core/packet";
import {
  applyMove,
  BAR,
  diceText,
  foeAt,
  isRace,
  legalMovesInfo,
  moveNotation,
  moveRuleIds,
  OFF,
  ownAt,
  pipCount,
  PLAYER_NAMES,
  type BackgammonMove,
  type BackgammonState, gameResult
} from "./engine";

export interface BackgammonPacket extends BasePacket {
  dice: number[];
  doubles: boolean;
  /** Number of dice actually played. */
  diceUsed: number;
  /** Dice in the roll (4 for doubles). */
  diceInRoll: number;
  hits: number;
  /** Pips the hit checkers lose. */
  hitPips: number;
  entered: number;
  borneOff: number;
  /** Mover's own point numbers that became made points (2+ checkers) with this move. */
  madePoints: number[];
  /** Mover's blots after the move, in their own numbers, that the opponent could hit. */
  blots: number[];
  /** How many of the 36 possible rolls let the opponent hit a blot. */
  shots: number;
  shotPct: number;
  pipsAfter: { mover: number; foe: number };
  /** Contact is over: the sides have passed each other. */
  race: boolean;
  /** This move broke contact. */
  raceStarts: boolean;
  /** Longest run of made points for the mover after the move. */
  prime: number;
  bothDiceRule: boolean;
  largerDieRule: boolean;
  allHome: boolean;
  /** What the move changed (see insightFacts). */
  insight?: BackgammonInsight;
}

export interface BackgammonInsight {
  /** Pip counts before the move. */
  pipsBefore: { mover: number; foe: number };
  /** Opponent checkers on the bar after the move. */
  foeOnBar: number;
  /** Points 1-6 in the mover's home board held by two or more of their checkers, after the move. */
  homeClosed: number;
}

const WHY_RULES: WhyRules<BackgammonState, BackgammonMove> = {
  turn: (s) => s.toMove,
  moves: (s) => legalMovesInfo(s).moves,
  apply: applyMove,
  result: gameResult,
  notation: (_s, m) => moveNotation(m),
  names: PLAYER_NAMES,
  repliesKnown: false,
};

/** Facts to compare moves by: a hit, rolls that hit back, and points closed in the home board. */
function moveFacts(before: BackgammonState, move: BackgammonMove): Fact[] {
  const n = moveNotation(move);
  const me = before.toMove;
  const foe = (1 - me) as PlayerId;
  const after = applyMove(before, move);
  const facts: Fact[] = [];
  if (move.steps.some((x) => x.hit)) facts.push({ key: "hit", rank: 80, miss: `It does not hit; ${n} does.` });
  if (!gameResult(after)) facts.push(measure("shots", 70, shotsAgainst(after, foe), "low", (a, p, pn) => `It would give ${PLAYER_NAMES[foe]} ${a} of 36 rolls that hit a blot, against ${p} after ${pn}.`, 2));
  facts.push(measure("home", 50, insightFacts(before, move).insight.homeClosed, "high", (a, p, pn) => `It would hold ${count(a, "point", "points")} in ${possessive(PLAYER_NAMES[me])} home board, against ${numWord(p)} after ${pn}.`));
  return facts;
}

/** Why the bot passed over `alt`: the first engine fact that tells it apart from the move played. */
export function whyNot(before: Parameters<typeof WHY_RULES.apply>[0], played: Parameters<typeof WHY_RULES.apply>[1], alt: string): string | null {
  return whyNotWith(WHY_RULES, before, played, alt, moveFacts);
}

/** Engine facts: the race before the move, and what a checker on the bar is up against. */
export function insightFacts(before: BackgammonState, move: BackgammonMove): { insight: BackgammonInsight } {
  const p = before.toMove;
  const foe = (1 - p) as PlayerId;
  const after = applyMove(before, move);
  let homeClosed = 0;
  for (let k = 1; k <= 6; k++) if (ownAt(after, p, k) >= 2) homeClosed++;
  return { insight: { pipsBefore: { mover: pipCount(before, p), foe: pipCount(before, foe) }, foeOnBar: after.bar[foe], homeClosed } };
}

/** Layer 1b: a checker on the bar against the home board, and the race when it swings. */
function insightLine(p: BackgammonPacket): string | null {
  const ins = p.insight;
  if (!ins || p.diceUsed === 0) return null;
  const who = PLAYER_NAMES[p.player];
  const foe = PLAYER_NAMES[1 - p.player];
  const parts: string[] = [];
  if (ins.foeOnBar > 0 && ins.homeClosed > 0 && (p.hits > 0 || p.madePoints.some((k) => k <= 6))) {
    const c = ins.homeClosed;
    const on = ins.foeOnBar === 1 ? "a checker" : `${NUM[ins.foeOnBar] ?? ins.foeOnBar} checkers`;
    if (c === 6) parts.push(`${foe} has ${on} on the bar and ${who}'s home board is closed, so ${foe} cannot come in until a point opens.`);
    else parts.push(`${foe} has ${on} on the bar facing ${c === 1 ? "one closed point" : `${NUM[c] ?? c} closed points`}: ${36 - c * c} of 36 rolls bring one in.`);
  }
  const lead = p.pipsAfter.foe - p.pipsAfter.mover;
  const leadBefore = ins.pipsBefore.foe - ins.pipsBefore.mover;
  // The race in plain words when a hit swings it.
  if (p.hits > 0) {
    if (lead === 0) parts.push(`The race is level at ${p.pipsAfter.mover} pips each.`);
    else parts.push(`${lead > 0 ? who : foe} ${Math.sign(lead) !== Math.sign(leadBefore) ? "now leads" : "leads"} the race by ${Math.abs(lead)} pips, ${Math.min(p.pipsAfter.mover, p.pipsAfter.foe)} to ${Math.max(p.pipsAfter.mover, p.pipsAfter.foe)}.`);
  }
  return insightText(parts);
}

function madeSet(s: BackgammonState, p: PlayerId): Set<number> {
  const out = new Set<number>();
  for (let k = 1; k <= 24; k++) if (ownAt(s, p, k) >= 2) out.add(k);
  return out;
}

function primeLen(s: BackgammonState, p: PlayerId): number {
  let best = 0;
  let run = 0;
  for (let k = 1; k <= 24; k++) {
    if (ownAt(s, p, k) >= 2) best = Math.max(best, ++run);
    else run = 0;
  }
  return best;
}

/** Exact count of the 36 rolls that let `hitter` hit at least one blot (by trying every roll). */
export function shotsAgainst(s: BackgammonState, hitter: PlayerId): number {
  let shots = 0;
  for (let a = 1; a <= 6; a++) {
    for (let b = a; b <= 6; b++) {
      const st = { ...s, toMove: hitter, dice: [a, b] };
      const hits = legalMovesInfo(st).moves.some((m) => m.steps.some((x) => x.hit));
      if (hits) shots += a === b ? 1 : 2;
    }
  }
  return shots;
}

export function buildFactPacket(
  before: BackgammonState,
  move: BackgammonMove,
  search: SearchResult<BackgammonMove>,
  prevMoverWinPct: number,
): BackgammonPacket {
  const info = legalMovesInfo(before);
  const after = applyMove(before, move);
  const p = before.toMove;
  const foe = (1 - p) as PlayerId;
  const notation = moveNotation(move);
  const chosen = search.candidates.find((c) => moveNotation(c.move) === notation);
  const winPct = info.moves.length === 1 || !chosen ? prevMoverWinPct : Math.round(chosen.winRate * 100);

  const madeBefore = madeSet(before, p);
  const madePoints = [...madeSet(after, p)].filter((k) => !madeBefore.has(k)).sort((a, b) => a - b);
  // Blots the opponent might hit: a lone checker with an opposing checker behind it.
  const race = isRace(after);
  const shots = race ? 0 : shotsAgainst(after, foe);
  const blots: number[] = [];
  if (shots > 0) {
    for (let k = 1; k <= 24; k++) {
      if (ownAt(after, p, k) !== 1) continue;
      let behind = after.bar[foe] > 0;
      for (let j = 1; j < k; j++) if (foeAt(after, p, j) > 0) behind = true;
      if (behind) blots.push(k);
    }
  }
  const hitSteps = move.steps.filter((x) => x.hit);
  const allHome = after.bar[p] === 0 && [...Array(18)].every((_, i) => ownAt(after, p, i + 7) === 0);

  return {
    ply: before.ply,
    player: p,
    notation,
    ruleIds: moveRuleIds(before, move, info),
    legalMoveCount: info.moves.length,
    candidates: search.candidates.slice(0, 3).map((c) => ({
      notation: moveNotation(c.move),
      winRate: Math.round(c.winRate * 100),
      visits: c.visits,
    })),
    winPct,
    p0WinPct: p === 0 ? winPct : 100 - winPct,
    swing: winPct - prevMoverWinPct,
    reaction: null,
    keyMoment: false,
    dice: move.dice,
    doubles: move.dice[0] === move.dice[1],
    diceUsed: move.steps.length,
    diceInRoll: move.dice[0] === move.dice[1] ? 4 : 2,
    hits: hitSteps.length,
    // A checker hit on the mover's point k sat on the foe's point 25 - k, so it loses k pips.
    hitPips: hitSteps.reduce((n, x) => n + x.to, 0),
    entered: move.steps.filter((x) => x.from === BAR).length,
    borneOff: move.steps.filter((x) => x.to === OFF).length,
    madePoints,
    blots,
    shots,
    shotPct: Math.round((shots / 36) * 100),
    pipsAfter: { mover: pipCount(after, p), foe: pipCount(after, foe) },
    race,
    raceStarts: race && !isRace(before),
    prime: primeLen(after, p),
    bothDiceRule: info.bothDiceRuleApplied,
    largerDieRule: info.largerDieRuleApplied,
    allHome,
    ...insightFacts(before, move)
  };
}

const NUM = ["no", "one", "two", "three", "four"];
const capitalise = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);

/** Version 1 explanations: sentence templates filled only from the packet. */
export function explainMove(p: BackgammonPacket): MoveText {
  const who = PLAYER_NAMES[p.player];
  const foe = PLAYER_NAMES[1 - p.player];
  const roll = diceText(p.dice);
  let what: string;
  if (p.diceUsed === 0) {
    what = `${who} rolls ${roll} but has no legal move, so the turn passes.`;
  } else {
    what = `${who} rolls ${roll} and plays ${p.notation}.`;
    if (p.hits === 1) what += ` That hits a lone ${foe} checker and sends it to the bar.`;
    if (p.hits > 1) what += ` That hits ${NUM[p.hits] ?? p.hits} lone ${foe} checkers and sends them to the bar.`;
    if (p.madePoints.length) {
      what += ` ${who} makes the ${list(p.madePoints.map(String))} point${p.madePoints.length > 1 ? "s" : ""}.`;
    }
    if (p.borneOff > 0) what += ` ${p.borneOff === 1 ? "One checker is" : `${capitalise(String(NUM[p.borneOff] ?? p.borneOff))} checkers are`} borne off.`;
  }

  const why: string[] = [];
  if (p.diceUsed === 0) {
    why.push(
      p.entered === 0 && p.ruleIds.includes("move.blocked")
        ? `Every point ${who} could reach with this roll is closed by two or more ${foe} checkers, or a checker on the bar could not come in.`
        : "",
    );
  } else {
    why.push(
      p.doubles
        ? "Doubles are played four times, and each move goes forward that many points."
        : "Each die moves one checker forward that many points, onto a point that is not held by two or more opposing checkers.",
    );
    if (p.entered > 0) why.push(`A checker on the bar must come back in first, entering in ${foe}'s home board.`);
    if (p.hits > 0) why.push("Landing on a single opposing checker (a blot) is allowed and hits it.");
    if (p.borneOff > 0) why.push(`All of ${who}'s checkers were in the home board, so bearing off was allowed.`);
    if (p.diceUsed < p.diceInRoll) why.push(`Only ${NUM[p.diceUsed] ?? p.diceUsed} of the ${NUM[p.diceInRoll]} moves could be played; the rest are lost.`);
  }
  if (p.bothDiceRule) why.push("The rules require using as much of the roll as possible, which ruled out some plays.");
  if (p.largerDieRule) why.push("Only one die could be played, so the rules required the larger one.");
  if (p.legalMoveCount === 1 && p.diceUsed > 0) why.push(`This was ${who}'s only legal play.`);

  const smart = smartLines(p, PLAYER_NAMES, true);
  return { what, insight: insightLine(p), why: why.filter(Boolean).join(" "), smart: smart.length ? smart.join(" ") : null };
}

export function checkTextAgainstPacket(text: string, p: BackgammonPacket): string[] {
  const ins = p.insight;
  const entry = ins ? [36 - ins.homeClosed * ins.homeClosed] : [];
  return checkNumbers(text, [...basePacketNumbers(p), p.shots, p.shotPct, ...p.madePoints, ...entry]);
}

/** Plain strategy labels read straight off the packet. */
export function strategyTags(p: BackgammonPacket): StrategyTag[] {
  const foe = PLAYER_NAMES[1 - p.player];
  const who = PLAYER_NAMES[p.player];
  const tags: StrategyTag[] = [];
  if (p.diceUsed === 0) {
    tags.push({ id: "only", label: "Shut out", detail: `${who} cannot move at all this turn.` });
    return tags;
  }
  if (p.legalMoveCount === 1) tags.push({ id: "only", label: "Only play", detail: "Every other way to play the roll was against the rules." });
  if (p.hits > 0) {
    tags.push({
      id: "capture",
      label: "Hit",
      detail: `${foe} must bring ${p.hits > 1 ? "those checkers" : "that checker"} back in from the bar before moving anything else, losing ${p.hitPips} pips of progress.`,
    });
  }
  const home = p.madePoints.filter((k) => k <= 6);
  if (home.length) {
    tags.push({ id: "king", label: "Close a home point", detail: `${foe} can no longer land on the ${list(home.map(String))} point, which matters if ${foe} is ever hit.` });
  } else if (p.madePoints.some((k) => k >= 19)) {
    const deep = p.madePoints.filter((k) => k >= 19);
    tags.push({ id: "safe", label: "Anchor", detail: `Holds the ${list(deep.map(String))} point in ${foe}'s home board: a safe landing spot that ${foe} can never hit.` });
  } else if (p.madePoints.length) {
    tags.push({ id: "king", label: "Make a point", detail: `Two checkers on the ${list(p.madePoints.map(String))} point block ${foe} and are safe from hits.` });
  }
  if (p.prime >= 4 && !p.race) tags.push({ id: "threat", label: "Build a prime", detail: `${p.prime} blocked points in a row; ${foe}'s checkers behind them find it hard to pass.` });
  if (p.raceStarts) {
    const lead = p.pipsAfter.foe - p.pipsAfter.mover;
    tags.push({
      id: "quiet",
      label: "Contact is over",
      detail: `Nobody can hit any more, so it is a pure race. ${lead >= 0 ? `${who} leads by ${lead} pips.` : `${who} trails by ${-lead} pips.`}`,
    });
  }
  if (p.borneOff > 0) tags.push({ id: "multi", label: "Bear off", detail: `${who} has ${p.pipsAfter.mover} pips left to go; ${foe} has ${p.pipsAfter.foe}.` });
  if (p.shots > 0) {
    tags.push({
      id: "risk",
      label: "Takes a risk",
      detail: `Leaves a blot on ${list(p.blots.map(String))}. ${foe} hits with ${p.shots} of 36 rolls (${p.shotPct}%).`,
    });
  } else if (!p.race && p.hits === 0) {
    tags.push({ id: "safe", label: "Safe play", detail: `Leaves no blot that ${foe} can hit.` });
  }
  if (tags.length === 0) tags.push({ id: "quiet", label: "Race on", detail: `${who} needs ${p.pipsAfter.mover} pips, ${foe} needs ${p.pipsAfter.foe}.` });
  return tags;
}

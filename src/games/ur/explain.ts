import type { SearchResult } from "../../bots/mcts";
import { measure, numWord, whyNotWith, type Fact, type WhyRules } from "../../core/why-not";
import { insightText, possessive } from "../../core/insight";
import { basePacketNumbers, checkNumbers, list, smartLines, type BasePacket, type MoveText, type StrategyTag } from "../../core/packet";
import {
  applyMove,
  pipsLeft,
  hitChance,
  isRosette,
  isShared,
  legalMoves,
  MIDDLE,
  moveNotation,
  moveRuleIds,
  OFF,
  PLAYER_NAMES,
  ROLL_P,
  target,
  winChance,
  type UrMove,
  type UrState, gameResult
} from "./engine";

export interface UrPacket extends BasePacket {
  roll: number;
  /** -1 when no piece moved. */
  from: number;
  to: number;
  captured: boolean;
  rosette: boolean;
  /** Landed on the shared middle rosette. */
  middle: boolean;
  bornOff: boolean;
  entered: boolean;
  /** Left the shared row for the mover's own row (safe from here). */
  homeStretch: boolean;
  /** Chance, in percent, the opponent hits the moved piece with their next roll. */
  danger: number;
  /** Chance, in percent, the moved piece was in danger where it stood. */
  dangerBefore: number;
  /** Squares of opponent pieces the moved piece could hit next turn. */
  targets: number[];
  /** Pieces borne off per seat after the move. */
  offCounts: number[];
  /** Why there was no move: rolled 0, or every move blocked. */
  stuck: "zero" | "blocked" | null;
  /** What the move changed (see insightFacts). */
  insight?: UrInsight;
}

export interface UrInsight {
  /** Squares each side still has to move, all pieces together, after the move: [Dark, Light]. */
  pips: number[];
}

const WHY_RULES: WhyRules<UrState, UrMove> = {
  turn: (s) => s.toMove,
  moves: legalMoves,
  apply: applyMove,
  result: gameResult,
  notation: (s, m) => moveNotation(m, s),
  names: PLAYER_NAMES,
  repliesKnown: false,
};

/** Facts to compare moves by: a capture, a rosette, and the worst chance of being hit next throw. */
function moveFacts(before: UrState, move: UrMove): Fact[] {
  if (move.from < 0) return [];
  const n = moveNotation(move, before);
  const me = before.toMove;
  const foe = (1 - me) as 0 | 1;
  const to = target(before, me, move.from, move.roll);
  if (to === null) return [];
  const after = applyMove(before, move);
  const facts: Fact[] = [];
  if (isShared(to) && before.pieces[foe].includes(to)) facts.push({ key: "capture", rank: 80, miss: `It does not capture; ${n} does.` });
  if (isRosette(to)) facts.push({ key: "rosette", rank: 65, miss: `It does not land on a rosette for another throw; ${n} does.` });
  // Only when the opponent throws next: after a rosette the mover throws again first.
  if (after.toMove !== foe) return facts;
  const risk = Math.round(100 * Math.max(0, ...after.pieces[me].filter((x) => x !== OFF).map((x) => hitChance(after, me, x))));
  facts.push(measure("risk", 70, risk, "low", (a, p, pn) => `It would leave a piece with a ${a}% chance of being hit on ${possessive(PLAYER_NAMES[foe])} next throw, against ${p}% after ${pn}.`, 10));
  return facts;
}

/** Why the bot passed over `alt`: the first engine fact that tells it apart from the move played. */
export function whyNot(before: Parameters<typeof WHY_RULES.apply>[0], played: Parameters<typeof WHY_RULES.apply>[1], alt: string): string | null {
  return whyNotWith(WHY_RULES, before, played, alt, moveFacts);
}

/** Engine facts: the race in squares. */
export function insightFacts(before: UrState, move: UrMove): { insight: UrInsight } {
  const after = applyMove(before, move);
  return { insight: { pips: [pipsLeft(after, 0), pipsLeft(after, 1)] } };
}

/** Layer 1b: the race in plain words after a capture. */
function insightLine(p: UrPacket): string | null {
  const ins = p.insight;
  if (!ins || !p.captured) return null;
  const who = PLAYER_NAMES[p.player];
  const foe = PLAYER_NAMES[1 - p.player];
  const a = ins.pips[p.player];
  const b = ins.pips[1 - p.player];
  return insightText([a === b ? `The race is level: both sides have ${a} squares to go.` : `${a < b ? who : foe} leads the race: ${Math.min(a, b)} squares to go against ${Math.max(a, b)}.`]);
}

export function buildFactPacket(before: UrState, move: UrMove, search: SearchResult<UrMove>, prevMoverWinPct: number): UrPacket {
  const seat = before.toMove;
  const foe = 1 - seat;
  const legal = legalMoves(before);
  const after = applyMove(before, move);
  const chosen = search.candidates.find((c) => c.move.from === move.from);
  const winPct = legal.length === 1 || !chosen ? Math.round(winChance(after, seat) * 100) : Math.round(chosen.winRate * 100);
  const to = move.from >= 0 ? target(before, seat, move.from, move.roll)! : -1;
  const captured = move.from >= 0 && isShared(to) && before.pieces[foe].includes(to);
  const targets: number[] = [];
  if (to >= 1 && to < OFF) for (let d = 1; d <= 4; d++) {
    const t = to + d;
    if (isShared(t) && after.pieces[foe].includes(t) && !(t === MIDDLE && after.options.safeRosette)) targets.push(t);
  }
  return {
    ply: before.ply,
    player: seat,
    notation: moveNotation(move, before),
    ruleIds: moveRuleIds(before, move),
    legalMoveCount: legal.length,
    candidates: search.candidates.slice(0, 3).map((c) => ({ notation: moveNotation(c.move, before), winRate: Math.round(c.winRate * 100), visits: c.visits })),
    winPct,
    p0WinPct: seat === 0 ? winPct : 100 - winPct,
    swing: winPct - prevMoverWinPct,
    reaction: null,
    keyMoment: false,
    roll: move.roll,
    from: move.from,
    to,
    captured,
    rosette: to >= 0 && isRosette(to),
    middle: to === MIDDLE,
    bornOff: to === OFF,
    entered: move.from === 0,
    homeStretch: move.from >= 0 && move.from <= 12 && to >= 13,
    danger: to >= 0 && to < OFF ? Math.round(hitChance({ ...after, toMove: (1 - seat) as 0 | 1 }, seat, to) * 100) : 0,
    dangerBefore: move.from > 0 ? Math.round(hitChance(before, seat, move.from) * 100) : 0,
    targets,
    offCounts: after.pieces.map((p) => p.filter((x) => x === OFF).length),
    stuck: move.from >= 0 ? null : move.roll === 0 ? "zero" : "blocked",
    ...insightFacts(before, move)
  };
}

const sq = (n: number) => (n === 0 ? "off the board" : `square ${n}`);

export function explainMove(p: UrPacket): MoveText {
  const who = PLAYER_NAMES[p.player];
  const foe = PLAYER_NAMES[1 - p.player];
  let what: string;
  if (p.stuck === "zero") what = `${who} rolls 0 and cannot move.`;
  else if (p.stuck === "blocked") what = `${who} rolls ${p.roll}, but no piece can use it, so the turn passes.`;
  else if (p.entered) what = `${who} rolls ${p.roll} and brings a new piece onto square ${p.to}.`;
  else if (p.bornOff) what = `${who} rolls ${p.roll} and moves a piece from square ${p.from} off the board.`;
  else what = `${who} rolls ${p.roll} and moves a piece from square ${p.from} to square ${p.to}.`;
  if (p.captured) what += ` It lands on ${foe}'s piece and sends it back to start.`;
  if (p.rosette) what += ` That is a rosette, so ${who} rolls again.`;
  const why: string[] = [];
  if (p.stuck === "zero") why.push("A roll of 0 means no marked tips came up. It happens once in 16 throws.");
  else if (p.stuck === "blocked") why.push(`A piece cannot land on its own side's piece${p.roll >= 1 ? ", cannot overshoot the exit when an exact roll is needed," : ""} and cannot land on a piece guarded by the middle rosette.`);
  else {
    why.push(`A piece moves exactly the number rolled, ${p.roll}.`);
    if (p.captured) why.push("Landing on an opponent's piece in the shared middle row captures it.");
    if (p.rosette) why.push("Landing on any rosette earns another roll.");
    if (p.bornOff) why.push("A piece that passes the last square leaves the board, finished.");
  }
  if (p.legalMoveCount === 1 && !p.stuck) why.push(`This was ${who}'s only legal move.`);
  const smart = smartLines(p, PLAYER_NAMES, true);
  if (p.danger > 0 && !p.stuck) smart.push(`${foe} hits that piece next turn with ${p.danger}% of rolls.`);
  return { what, insight: insightLine(p), why: why.join(" "), smart: smart.length ? smart.join(" ") : null };
}

export function checkTextAgainstPacket(text: string, p: UrPacket): string[] {
  return checkNumbers(text, [...basePacketNumbers(p), p.danger, p.dangerBefore]);
}

export function strategyTags(p: UrPacket): StrategyTag[] {
  const who = PLAYER_NAMES[p.player];
  const foe = PLAYER_NAMES[1 - p.player];
  const tags: StrategyTag[] = [];
  if (p.stuck) return [{ id: "only", label: "No move", detail: p.stuck === "zero" ? "Rolled 0." : "Every piece was blocked." }];
  if (p.legalMoveCount === 1) tags.push({ id: "only", label: "Only move", detail: "Every other piece was blocked." });
  if (p.captured) tags.push({ id: "capture", label: "Capture", detail: `${foe}'s piece goes back to the start and must run the whole route again.` });
  if (p.middle) tags.push({ id: "king", label: "Middle rosette", detail: p.danger === 0 ? `${who} holds the safe square in the middle of the shared row and rolls again.` : `${who} takes the middle rosette and rolls again.` });
  else if (p.rosette) tags.push({ id: "king", label: "Rosette", detail: `${who} rolls again.` });
  if (p.bornOff) tags.push({ id: "safe", label: "Bear off", detail: `${who} has ${p.offCounts[p.player]} pieces home.` });
  else if (p.homeStretch) tags.push({ id: "safe", label: "Out of danger", detail: "Back on its own row, the piece can no longer be captured." });
  else if (p.dangerBefore > 0 && p.danger === 0) tags.push({ id: "safe", label: "Escape", detail: `The piece was in reach of ${foe} and now is not.` });
  if (p.targets.length) tags.push({ id: "threat", label: "Attack", detail: `Now behind ${foe}'s ${p.targets.length === 1 ? "piece" : "pieces"} on ${list(p.targets.map(sq))}, close enough to hit next turn.` });
  if (p.danger > 0) tags.push({ id: "risk", label: "Exposed", detail: `${foe} can hit it with ${p.danger}% of rolls.` });
  if (p.entered && tags.length === 0) tags.push({ id: "quiet", label: "New piece", detail: "Pieces on your own row are safe, so it can wait there for a good moment to cross the middle." });
  if (tags.length === 0) tags.push({ id: "quiet", label: "Advance", detail: "Moves the race along." });
  return tags;
}

export { ROLL_P };

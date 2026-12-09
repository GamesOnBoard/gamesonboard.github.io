import type { SearchResult } from "../../bots/mcts";
import { measure, numWord, whyNotWith, type Fact, type WhyRules } from "../../core/why-not";
import { insightText, count } from "../../core/insight";
import { basePacketNumbers, checkNumbers, list, smartLines, type BasePacket, type MoveText, type StrategyTag } from "../../core/packet";
import {
  applyMove,
  captured,
  cellName,
  foxBehind,
  foxMobility,
  geeseLeft,
  GEESE_NEEDED,
  hangingGeese,
  legalMoves,
  moveNotation,
  moveRuleIds,
  PLAYER_NAMES,
  type FoxGeeseMove,
  type FoxGeeseState, foxGeeseEngine
} from "./engine";

export interface FoxGeesePacket extends BasePacket {
  path: string[];
  /** Points of the geese the fox jumped. */
  taken: string[];
  geeseLeft: number;
  /** Captures the fox still needs to win. */
  foxNeeds: number;
  /** Moves the fox has after this move (steps and jumps). */
  foxRoom: number;
  /** Geese the fox could jump on its next turn. */
  hanging: string[];
  trapped: boolean;
  slipped: boolean;
  /** What the move changed (see insightFacts). */
  insight?: FoxGeeseInsight;
}

export interface FoxGeeseInsight {
  /** Geese the fox could jump before this move (as if it were the fox's turn) and can no longer. */
  covered: string[];
  /** Fox's legal moves before the move. */
  foxRoomBefore: number;
}

const WHY_RULES: WhyRules<FoxGeeseState, FoxGeeseMove> = {
  turn: (s) => s.toMove,
  moves: legalMoves,
  apply: applyMove,
  result: (s) => foxGeeseEngine.result(s),
  notation: moveNotation,
  names: PLAYER_NAMES,
};

/** Facts to compare moves by: geese taken (fox), geese left open and the fox's room (geese). */
function moveFacts(before: FoxGeeseState, move: FoxGeeseMove): Fact[] {
  const after = applyMove(before, move);
  if (before.toMove === 1) {
    return [measure("takes", 80, captured(before, move).length, "high", (a, p, pn) => (a === 0 ? `It takes no goose; ${pn} takes ${count(p, "goose", "geese")}.` : `It takes ${count(a, "goose", "geese")}, against ${numWord(p)} for ${pn}.`))];
  }
  return [
    ...hangingGeese(after).map((c) => ({ key: `open:${c}`, rank: 70, bad: `It would leave the goose on ${cellName(c)} open to the fox.` })),
    measure("fox-room", 40, foxMobility(after), "low", (a, p, pn) => `It would leave the fox ${count(a, "move", "moves")}, against ${numWord(p)} after ${pn}.`),
  ];
}

/** Why the bot passed over `alt`: the first engine fact that tells it apart from the move played. */
export function whyNot(before: Parameters<typeof WHY_RULES.apply>[0], played: Parameters<typeof WHY_RULES.apply>[1], alt: string): string | null {
  return whyNotWith(WHY_RULES, before, played, alt, moveFacts);
}

/** Engine facts: geese a goose move covered, and the fox's room before it. */
export function insightFacts(before: FoxGeeseState, move: FoxGeeseMove): { insight: FoxGeeseInsight } {
  const after = applyMove(before, move);
  const covered = before.toMove === 0 ? hangingGeese(before).filter((c) => !hangingGeese(after).includes(c) && after.cells[c] !== 0).map(cellName) : [];
  return { insight: { covered, foxRoomBefore: foxMobility(before) } };
}

/** Layer 1b: geese covered, the fox running out of room, and the count after a capture. */
function insightLine(p: FoxGeesePacket): string | null {
  const ins = p.insight;
  if (!ins || p.trapped || p.slipped) return null;
  const parts: string[] = [];
  if (p.player === 1 && p.taken.length) {
    if (p.foxNeeds > 0) parts.push(`The fox wins after ${p.foxNeeds} more capture${p.foxNeeds === 1 ? "" : "s"}, unless the geese trap it first.`);
  }
  if (p.player === 0) {
    if (ins.covered.length && p.hanging.length === 0) parts.push(`It covers ${ins.covered.length === 1 ? `the goose on ${ins.covered[0]}` : `the geese on ${list(ins.covered)}`}, so the fox has nothing to jump.`);
    if (p.foxRoom > 0 && p.foxRoom <= 3 && p.foxRoom < ins.foxRoomBefore) parts.push(`The fox is down to ${p.foxRoom} move${p.foxRoom === 1 ? "" : "s"}, from ${ins.foxRoomBefore}.`);
  }
  return insightText(parts);
}

export function buildFactPacket(before: FoxGeeseState, move: FoxGeeseMove, search: SearchResult<FoxGeeseMove>, prevMoverWinPct: number): FoxGeesePacket {
  const p = before.toMove;
  const after = applyMove(before, move);
  const legal = legalMoves(before);
  const key = move.path.join("-");
  const chosen = search.candidates.find((c) => c.move.path.join("-") === key);
  const winPct = legal.length === 1 || !chosen ? prevMoverWinPct : Math.round(chosen.winRate * 100);
  const left = geeseLeft(after);
  const room = foxMobility(after);
  return {
    ply: before.ply,
    player: p,
    notation: moveNotation(before, move),
    ruleIds: moveRuleIds(before, move),
    legalMoveCount: legal.length,
    candidates: search.candidates.slice(0, 3).map((c) => ({ notation: moveNotation(before, c.move), winRate: Math.round(c.winRate * 100), visits: c.visits })),
    winPct,
    p0WinPct: p === 0 ? winPct : 100 - winPct,
    swing: winPct - prevMoverWinPct,
    reaction: null,
    keyMoment: false,
    path: move.path.map(cellName),
    taken: captured(before, move).map(cellName),
    geeseLeft: left,
    foxNeeds: Math.max(0, left - GEESE_NEEDED + 1),
    foxRoom: room,
    hanging: p === 0 && left >= GEESE_NEEDED ? hangingGeese(after).map(cellName) : [],
    trapped: p === 0 && room === 0,
    slipped: p === 1 && foxBehind(after),
    ...insightFacts(before, move)
  };
}

export function explainMove(p: FoxGeesePacket): MoveText {
  const from = p.path[0];
  const to = p.path[p.path.length - 1];
  let what: string;
  if (p.player === 0) what = `The geese move a goose from ${from} to ${to}.`;
  else if (p.taken.length) what = `The fox jumps from ${from} to ${to}, capturing ${p.taken.length === 1 ? "the goose" : `${p.taken.length} geese`} on ${list(p.taken)}. ${p.geeseLeft} geese remain.`;
  else what = `The fox steps from ${from} to ${to}.`;
  if (p.trapped) what += " The fox cannot move: it is trapped.";
  if (p.slipped) what += " The fox is now behind every goose.";
  const why: string[] = [];
  if (p.player === 0) why.push("A goose moves one point along a line, forward or sideways, never backward.");
  else if (p.taken.length) why.push("The fox captures by jumping over a goose next to it, along a line, to the empty point just beyond. It may chain several jumps in one turn.");
  else why.push("The fox moves one point along any line, in any direction.");
  if (p.slipped) why.push("Geese never move backward, so once the fox is behind them all they can never trap it.");
  if (p.legalMoveCount === 1) why.push(`This was the ${PLAYER_NAMES[p.player].toLowerCase()}'s only legal move.`);
  const smart = smartLines(p, PLAYER_NAMES);
  return { what, insight: insightLine(p), why: why.join(" "), smart: smart.length ? smart.join(" ") : null };
}

export function checkTextAgainstPacket(text: string, p: FoxGeesePacket): string[] {
  const problems = checkNumbers(text, [...basePacketNumbers(p), p.geeseLeft, p.taken.length]);
  const allowed = new Set<string>([...p.path, ...p.taken, ...p.hanging, ...(p.insight?.covered ?? []), ...p.candidates.flatMap((c) => c.notation.split(/[-x]/))]);
  for (const sq of text.match(/\b[a-g][1-7]\b/g) ?? []) if (!allowed.has(sq)) problems.push(`point ${sq} is not in the facts`);
  return problems;
}

export function strategyTags(p: FoxGeesePacket): StrategyTag[] {
  if (p.trapped) return [{ id: "capture", label: "Fox trapped", detail: "The fox has no move left. The geese win." }];
  if (p.slipped) return [{ id: "capture", label: "Slipped through", detail: "The fox is behind every goose. The geese can never trap it now." }];
  const tags: StrategyTag[] = [];
  if (p.legalMoveCount === 1) tags.push({ id: "only", label: "Only move", detail: "Every other move was against the rules." });
  if (p.taken.length > 1) tags.push({ id: "multi", label: "Double jump", detail: `Takes ${p.taken.length} geese in one turn.` });
  else if (p.taken.length) tags.push({ id: "capture", label: "Capture", detail: `Takes the goose on ${p.taken[0]}.` });
  if (p.player === 0) {
    if (p.hanging.length) tags.push({ id: "risk", label: "Goose exposed", detail: `The fox can jump ${list(p.hanging.slice(0, 3))} next turn.` });
    else if (p.foxRoom <= 2) tags.push({ id: "threat", label: "Close in", detail: `The fox has only ${p.foxRoom} move${p.foxRoom === 1 ? "" : "s"} left.` });
    else tags.push({ id: "safe", label: "Keep the line", detail: "Every goose is backed up, so the fox has nothing to jump." });
  } else if (!p.taken.length) {
    tags.push(p.foxRoom >= 4 ? { id: "quiet", label: "Find space", detail: "The fox keeps room to move and looks for a gap." } : { id: "risk", label: "Hemmed in", detail: `The fox has only ${p.foxRoom} moves from here.` });
  }
  return tags;
}

import type { PlayerId } from "../../core/game";
import { measure, numWord, whyNotWith, type Fact, type WhyRules } from "../../core/why-not";
import type { SearchResult } from "../../bots/mcts";
import { insightText, count } from "../../core/insight";
import { basePacketNumbers, checkNumbers, list, smartLines, type BasePacket, type MoveText, type StrategyTag } from "../../core/packet";
import {
  applyMove,
  legalMoves,
  mark,
  moveNotation,
  moveRuleIds,
  openThrees,
  PLAYER_NAMES,
  pointName,
  winLine,
  winningPoints,
  type GomokuMove,
  type GomokuState, gomokuEngine
} from "./engine";

export interface GomokuPacket extends BasePacket {
  point: string;
  /** The winning line, if this move won. */
  won: string[];
  /** Opponent's winning points this stone filled. */
  blocked: string[];
  /** Points where the mover now wins next turn (fours). */
  fours: string[];
  /** Mover's open threes after the move that include this stone. */
  threes: string[][];
  /** Opponent's open threes this stone capped at one end. */
  cappedThrees: string[][];
  /** Opponent's winning points after the move. */
  foeWins: string[];
  /** What the move changed (see insightFacts). */
  insight?: GomokuInsight;
}

export interface GomokuInsight {
  /** Opponent's open threes still open after the move. */
  foeThrees: string[][];
  /** Open threes on the board before and after the move: [mover, opponent]. */
  threesBefore: [number, number];
  threesAfter: [number, number];
}

const WHY_RULES: WhyRules<GomokuState, GomokuMove> = {
  turn: (s) => s.toMove,
  moves: legalMoves,
  apply: applyMove,
  result: (s) => gomokuEngine.result(s),
  notation: moveNotation,
  names: PLAYER_NAMES,
};

/** Facts to compare moves by: fours and open threes on each side. */
function moveFacts(before: GomokuState, move: GomokuMove): Fact[] {
  const me = before.toMove;
  const foe = (1 - me) as PlayerId;
  const after = applyMove(before, move);
  const pts = (k: number) => count(k, "point", "points");
  const threes = (k: number) => count(k, "open three", "open threes");
  return [
    measure("my-fives", 70, winningPoints(after, mark(me)).length, "high", (a, p, pn) => `After it, ${PLAYER_NAMES[me]} would have ${pts(a)} that complete five, against ${numWord(p)} after ${pn}.`),
    measure("foe-threes", 60, openThrees(after, mark(foe)).length, "low", (a, p, pn) => `After it, ${PLAYER_NAMES[foe]} would still have ${threes(a)}, against ${numWord(p)} after ${pn}.`),
    measure("my-threes", 50, openThrees(after, mark(me)).length, "high", (a, p, pn) => `After it, ${PLAYER_NAMES[me]} would have ${threes(a)}, against ${numWord(p)} after ${pn}.`),
  ];
}

/** Why the bot passed over `alt`: the first engine fact that tells it apart from the move played. */
export function whyNot(before: Parameters<typeof WHY_RULES.apply>[0], played: Parameters<typeof WHY_RULES.apply>[1], alt: string): string | null {
  return whyNotWith(WHY_RULES, before, played, alt, moveFacts);
}

/** Engine facts: the opponent's open threes left standing, and the count on each side. */
export function insightFacts(before: GomokuState, move: GomokuMove): { insight: GomokuInsight } {
  const p = before.toMove;
  const me = mark(p);
  const them = mark((1 - p) as PlayerId);
  const after = applyMove(before, move);
  const foeThrees = openThrees(after, them);
  return {
    insight: {
      foeThrees: foeThrees.map((t) => t.map((x) => pointName(before.n, x))),
      threesBefore: [openThrees(before, me).length, openThrees(before, them).length],
      threesAfter: [openThrees(after, me).length, foeThrees.length],
    },
  };
}

/** Layer 1b: open threes left alone, and the count on each side. */
function insightLine(p: GomokuPacket): string | null {
  const ins = p.insight;
  if (!ins || p.won.length) return null;
  const who = PLAYER_NAMES[p.player];
  const foe = PLAYER_NAMES[1 - p.player];
  const parts: string[] = [];
  const t = ins.foeThrees[0];
  // A four of our own forces the reply, so an open three of theirs can wait.
  if (t && p.fours.length === 0 && p.foeWins.length === 0) parts.push(`${foe}'s open three on ${list(t)} is left uncapped, so ${foe} can make an open four next.`);
  const [a, b] = ins.threesAfter;
  if ((a !== ins.threesBefore[0] || b !== ins.threesBefore[1]) && !t && p.fours.length === 0) {
    parts.push(a === 0 && b === 0 ? "No open threes are left on the board." : `Open threes on the board: ${who} ${a}, ${foe} ${b}.`);
  }
  return insightText(parts);
}

export function buildFactPacket(
  before: GomokuState,
  move: GomokuMove,
  search: SearchResult<GomokuMove>,
  prevMoverWinPct: number,
): GomokuPacket {
  const n = before.n;
  const p = before.toMove;
  const foe = (1 - p) as PlayerId;
  const me = mark(p);
  const them = mark(foe);
  const after = applyMove(before, move);
  const legal = legalMoves(before);
  const chosen = search.candidates.find((c) => c.move.pt === move.pt);
  const forced = search.candidates.length === 1;
  const winPct = !chosen ? prevMoverWinPct : Math.round(chosen.winRate * 100);
  const nm = (x: number) => pointName(n, x);
  const foeWinsBefore = winningPoints({ ...before, toMove: foe }, them);
  const foeThreesBefore = openThrees(before, them).map((t) => t.join(","));
  const foeThreesAfter = new Set(openThrees(after, them).map((t) => t.join(",")));
  const line = winLine(after.board, n, move.pt, me, before.options.exactFive);
  return {
    ply: before.ply,
    player: p,
    notation: moveNotation(before, move),
    ruleIds: moveRuleIds(before, move),
    legalMoveCount: forced ? 1 : legal.length,
    candidates: search.candidates.slice(0, 3).map((c) => ({ notation: moveNotation(before, c.move), winRate: Math.round(c.winRate * 100), visits: c.visits })),
    winPct,
    p0WinPct: p === 0 ? winPct : 100 - winPct,
    swing: winPct - prevMoverWinPct,
    reaction: null,
    keyMoment: false,
    point: nm(move.pt),
    won: line ? line.map(nm) : [],
    blocked: foeWinsBefore.includes(move.pt) ? [nm(move.pt)] : [],
    fours: line ? [] : winningPoints({ ...after, toMove: p }, me).map(nm),
    threes: openThrees(after, me).filter((t) => t.includes(move.pt)).map((t) => t.map(nm)),
    cappedThrees: foeThreesBefore.filter((k) => !foeThreesAfter.has(k)).map((k) => k.split(",").map((x) => nm(Number(x)))),
    foeWins: line ? [] : winningPoints(after, them).map(nm),
    ...insightFacts(before, move)
  };
}

export function explainMove(p: GomokuPacket): MoveText {
  const who = PLAYER_NAMES[p.player];
  let what = `${who} places a stone on ${p.point}.`;
  if (p.won.length) what += ` That makes five in a row, from ${p.won[0]} to ${p.won[p.won.length - 1]}.`;
  const why: string[] = ["A stone may go on any empty point, and it stays there for the rest of the game."];
  if (p.won.length) why.push("An unbroken line of five wins.");
  if (p.legalMoveCount === 1 && p.blocked.length) why.push(`Any other move would have let the opponent win at ${p.point}.`);
  const smart = smartLines(p, PLAYER_NAMES);
  return { what, insight: insightLine(p), why: why.join(" "), smart: smart.length ? smart.join(" ") : null };
}

export function checkTextAgainstPacket(text: string, p: GomokuPacket): string[] {
  const problems = checkNumbers(text, basePacketNumbers(p));
  const allowed = new Set<string>([p.point, ...p.won, ...p.blocked, ...p.fours, ...p.threes.flat(), ...p.cappedThrees.flat(), ...p.foeWins, ...(p.insight?.foeThrees.flat() ?? []), ...p.candidates.map((c) => c.notation)]);
  for (const x of text.match(/\b[a-s]1?[0-9]\b/g) ?? []) if (!allowed.has(x)) problems.push(`point ${x} is not in the facts`);
  return problems;
}

export function strategyTags(p: GomokuPacket): StrategyTag[] {
  const who = PLAYER_NAMES[p.player];
  const foe = PLAYER_NAMES[1 - p.player];
  const tags: StrategyTag[] = [];
  if (p.won.length) return [{ id: "capture", label: "Five in a row", detail: `${who} wins.` }];
  if (p.blocked.length) tags.push({ id: "safe", label: "Block a four", detail: `${foe} would have won on ${p.point}.` });
  if (p.fours.length >= 2) tags.push({ id: "multi", label: "Double four", detail: `${who} can win at ${list(p.fours)}. ${foe} can only block one.` });
  else if (p.fours.length === 1 && p.threes.length) tags.push({ id: "multi", label: "Four and three", detail: `${foe} must block ${p.fours[0]}, and then the open three becomes an open four.` });
  else if (p.fours.length === 1) tags.push({ id: "threat", label: "Four", detail: `${who} wins at ${p.fours[0]} unless ${foe} blocks it now.` });
  else if (p.threes.length >= 2) tags.push({ id: "multi", label: "Double three", detail: `Two open threes at once. ${foe} cannot cap both.` });
  else if (p.threes.length === 1) tags.push({ id: "threat", label: "Open three", detail: `Three in a row with both ends free (${list(p.threes[0])}). If ${foe} ignores it, it becomes an open four that cannot be stopped.` });
  if (p.cappedThrees.length) tags.push({ id: "safe", label: "Cap a three", detail: `Closes one end of ${foe}'s open three, so it can no longer become an open four.` });
  if (p.foeWins.length) tags.push({ id: "risk", label: "Allows a win", detail: `${foe} can win at ${list(p.foeWins)}.` });
  if (tags.length === 0) tags.push({ id: "quiet", label: "Build up", detail: "Stones close to your others, near the middle, join the most possible lines." });
  return tags;
}

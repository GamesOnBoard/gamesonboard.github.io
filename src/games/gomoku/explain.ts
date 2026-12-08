import type { PlayerId } from "../../core/game";
import type { SearchResult } from "../../bots/mcts";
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
  type GomokuState,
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
  return { what, why: why.join(" "), smart: smart.length ? smart.join(" ") : null };
}

export function checkTextAgainstPacket(text: string, p: GomokuPacket): string[] {
  const problems = checkNumbers(text, basePacketNumbers(p));
  const allowed = new Set<string>([p.point, ...p.won, ...p.blocked, ...p.fours, ...p.threes.flat(), ...p.cappedThrees.flat(), ...p.foeWins, ...p.candidates.map((c) => c.notation)]);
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

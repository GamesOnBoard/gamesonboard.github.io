import type { PlayerId } from "../../core/game";
import type { SearchResult } from "../../bots/mcts";
import { basePacketNumbers, checkNumbers, list, smartLines, type BasePacket, type MoveText, type StrategyTag } from "../../core/packet";
import {
  applyMove,
  cellName,
  fours,
  height,
  legalMoves,
  mark,
  moveNotation,
  moveRuleIds,
  playableWins,
  PLAYER_NAMES,
  winningCells,
  type FourRowMove,
  type FourRowState,
} from "./engine";

export interface FourRowPacket extends BasePacket {
  pop: boolean;
  column: string;
  /** Cell the disc landed in, or the bottom cell pulled from. */
  cell: string;
  /** Line(s) of four this move completed for the mover. */
  won: string[][];
  /** Opponent's immediately playable winning cells this move filled. */
  blocked: string[];
  /** Mover's playable winning cells after the move (threats for next turn). */
  threats: string[];
  /** Mover's winning cells that are not yet playable (need the cell below filled). */
  laterThreats: string[];
  /** Opponent's playable winning cells after the move. */
  foeWins: string[];
  /** The move fills the cell just below an opponent's winning cell. */
  givesFoe: string[];
}

export function buildFactPacket(
  before: FourRowState,
  move: FourRowMove,
  search: SearchResult<FourRowMove>,
  prevMoverWinPct: number,
): FourRowPacket {
  const p = before.toMove;
  const foe = (1 - p) as PlayerId;
  const after = applyMove(before, move);
  const legal = legalMoves(before);
  const notation = moveNotation(before, move, before);
  const chosen = search.candidates.find((c) => c.move.col === move.col && c.move.pop === move.pop);
  const winPct = legal.length === 1 || !chosen ? prevMoverWinPct : Math.round(chosen.winRate * 100);
  const name = (x: number) => cellName(before.rows, x);
  const cellIdx = move.col * before.rows + (move.pop ? 0 : height(before, move.col));
  const foeBefore = playableWins({ ...before, toMove: foe }, mark(foe));
  const foeAfter = playableWins(after, mark(foe));
  const myAfterAll = winningCells(after, mark(p));
  const myPlayable = playableWins(after, mark(p));
  const foeAll = winningCells(after, mark(foe));
  return {
    ply: before.ply,
    player: p,
    notation,
    ruleIds: moveRuleIds(before, move),
    legalMoveCount: legal.length,
    candidates: search.candidates.slice(0, 3).map((c) => ({ notation: moveNotation(before, c.move, before), winRate: Math.round(c.winRate * 100), visits: c.visits })),
    winPct,
    p0WinPct: p === 0 ? winPct : 100 - winPct,
    swing: winPct - prevMoverWinPct,
    reaction: null,
    keyMoment: false,
    pop: move.pop,
    column: "abcdefghi"[move.col],
    cell: name(cellIdx),
    won: fours(after, mark(p)).map((ln) => ln.map(name)),
    blocked: foeBefore.filter((x) => !foeAfter.includes(x) && after.grid[x] !== 0).map(name),
    threats: myPlayable.map(name),
    laterThreats: myAfterAll.filter((x) => !myPlayable.includes(x)).map(name),
    foeWins: foeAfter.map(name),
    givesFoe: move.pop ? [] : foeAll.filter((x) => x === cellIdx + 1 && x % before.rows !== 0).map(name),
  };
}

export function explainMove(p: FourRowPacket): MoveText {
  const who = PLAYER_NAMES[p.player];
  let what = p.pop
    ? `${who} pulls their disc out of ${p.cell}, and column ${p.column} drops down one space.`
    : `${who} drops a disc in column ${p.column}. It lands on ${p.cell}.`;
  if (p.won.length) what += ` That makes four in a row (${list(p.won.map((ln) => `${ln[0]} to ${ln[3]}`))}).`;
  const why: string[] = [];
  if (p.pop) why.push("With this rule, a player may pull one of their own discs from the bottom row instead of dropping a disc.");
  else why.push("A dropped disc always falls to the lowest empty space of its column.");
  if (p.won.length) why.push("Four in a straight line, in any direction, wins the game.");
  if (p.legalMoveCount === 1) why.push(`This was ${who}'s only legal move.`);
  const smart = smartLines(p, PLAYER_NAMES);
  return { what, why: why.join(" "), smart: smart.length ? smart.join(" ") : null };
}

export function checkTextAgainstPacket(text: string, p: FourRowPacket): string[] {
  const problems = checkNumbers(text, basePacketNumbers(p));
  const allowed = new Set<string>([
    p.cell,
    ...p.won.flat(),
    ...p.blocked,
    ...p.threats,
    ...p.laterThreats,
    ...p.foeWins,
    ...p.givesFoe,
    ...p.candidates.map((c) => c.notation.replace("pull ", "")),
  ]);
  for (const sq of text.match(/\b[a-i][1-7]\b/g) ?? []) if (!allowed.has(sq)) problems.push(`cell ${sq} is not in the facts`);
  return problems;
}

export function strategyTags(p: FourRowPacket): StrategyTag[] {
  const who = PLAYER_NAMES[p.player];
  const foe = PLAYER_NAMES[1 - p.player];
  const tags: StrategyTag[] = [];
  if (p.won.length) return [{ id: "capture", label: "Four in a row", detail: `${who} wins.` }];
  if (p.legalMoveCount === 1) tags.push({ id: "only", label: "Only move", detail: "Every other move was against the rules." });
  if (p.blocked.length) tags.push({ id: "safe", label: "Block", detail: `Fills ${list(p.blocked)}, where ${foe} would have won.` });
  const above = (c: string) => c[0] + String(Number(c.slice(1)) + 1);
  const stacked = p.threats.find((t) => p.laterThreats.includes(above(t)));
  if (stacked) {
    tags.push({ id: "multi", label: "Stacked threats", detail: `${who} wins at ${stacked}, and blocking there lets ${who} win at ${above(stacked)} right above it.` });
  } else if (p.threats.length >= 2) tags.push({ id: "multi", label: "Double threat", detail: `${who} can win at ${list(p.threats)} next turn. ${foe} can only block one.` });
  else if (p.threats.length === 1) tags.push({ id: "threat", label: "Threat", detail: `${who} wins at ${p.threats[0]} next turn unless ${foe} blocks it.` });
  if (p.laterThreats.length && !stacked) {
    tags.push({ id: "king", label: "Waiting threat", detail: `${who} has a three that would win at ${list(p.laterThreats)} once the space below is filled. Neither side wants to fill it first.` });
  }
  if (p.givesFoe.length) tags.push({ id: "risk", label: "Opens a space", detail: `Lets ${foe} drop onto ${list(p.givesFoe)}, a cell that wins for them.` });
  else if (p.foeWins.length) tags.push({ id: "risk", label: "Allows a win", detail: `${foe} can win at ${list(p.foeWins)}.` });
  if (tags.length === 0) {
    tags.push({
      id: "quiet",
      label: "Build up",
      detail: "Middle columns join more possible lines than the edges, so discs there count for more.",
    });
  }
  return tags;
}

import type { PlayerId } from "../../core/game";
import { measure, numWord, whyNotWith, type Fact, type WhyRules } from "../../core/why-not";
import type { SearchResult } from "../../bots/mcts";
import { insightText, count } from "../../core/insight";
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
  type FourRowState, fourRowEngine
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
  /** What the move changed (see insightFacts). */
  insight?: FourRowInsight;
}

export interface FourRowInsight {
  /** Opponent's winning cells for later (not yet playable) that this disc filled. */
  spoiled: string[];
  /** Empty cells that would complete a four, before and after the move: [mover, opponent]. */
  spacesBefore: [number, number];
  spacesAfter: [number, number];
}

const WHY_RULES: WhyRules<FourRowState, FourRowMove> = {
  turn: (s) => s.toMove,
  moves: legalMoves,
  apply: applyMove,
  result: (s) => fourRowEngine.result(s),
  notation: (s, m) => moveNotation(s, m, s),
  names: PLAYER_NAMES,
};

/** Facts to compare moves by: future winning cells taken from the opponent, and winning spaces on each side. */
function moveFacts(before: FourRowState, move: FourRowMove): Fact[] {
  const n = moveNotation(before, move, before);
  const me = before.toMove;
  const foe = (1 - me) as PlayerId;
  const ins = insightFacts(before, move).insight;
  const after = applyMove(before, move);
  const spaces = (k: number) => count(k, "space", "spaces");
  return [
    ...ins.spoiled.map((c) => ({ key: `spoil:${c}`, rank: 60, miss: `It leaves ${c} free, a space that would complete a ${PLAYER_NAMES[foe]} four later; ${n} fills it.` })),
    measure("foe-spaces", 55, winningCells(after, mark(foe)).length, "low", (a, p, pn) => `After it, ${PLAYER_NAMES[foe]} would have ${spaces(a)} that would complete a four, against ${numWord(p)} after ${pn}.`),
    measure("my-spaces", 50, winningCells(after, mark(me)).length, "high", (a, p, pn) => `After it, ${PLAYER_NAMES[me]} would have ${spaces(a)} that would complete a four, against ${numWord(p)} after ${pn}.`),
  ];
}

/** Why the bot passed over `alt`: the first engine fact that tells it apart from the move played. */
export function whyNot(before: Parameters<typeof WHY_RULES.apply>[0], played: Parameters<typeof WHY_RULES.apply>[1], alt: string): string | null {
  return whyNotWith(WHY_RULES, before, played, alt, moveFacts);
}

/** Engine facts: future winning cells this disc took away, and how many each side has. */
export function insightFacts(before: FourRowState, move: FourRowMove): { insight: FourRowInsight } {
  const p = before.toMove;
  const foe = (1 - p) as PlayerId;
  const after = applyMove(before, move);
  const foeBefore = winningCells(before, mark(foe));
  const playableBefore = playableWins({ ...before, toMove: foe }, mark(foe));
  const spoiled = move.pop ? [] : foeBefore.filter((x) => after.grid[x] !== 0 && before.grid[x] === 0 && !playableBefore.includes(x));
  return {
    insight: {
      spoiled: spoiled.map((x) => cellName(before.rows, x)),
      spacesBefore: [winningCells(before, mark(p)).length, foeBefore.length],
      spacesAfter: [winningCells(after, mark(p)).length, winningCells(after, mark(foe)).length],
    },
  };
}

/** Layer 1b: winning spaces taken away, and who has more, in plain words. */
function insightLine(p: FourRowPacket): string | null {
  const ins = p.insight;
  if (!ins || p.won.length) return null;
  const who = PLAYER_NAMES[p.player];
  const foe = PLAYER_NAMES[1 - p.player];
  const parts: string[] = [];
  if (ins.spoiled.length) parts.push(`It also takes ${list(ins.spoiled)}, a space that would have completed a ${foe} four later on.`);
  const [a, b] = ins.spacesAfter;
  if (a !== ins.spacesBefore[0] || b !== ins.spacesBefore[1]) {
    if (a === 0 && b === 0) parts.push("Neither side has a space that would complete a four.");
    else parts.push(`Spaces that would complete a four: ${who} ${a}, ${foe} ${b}.`);
  }
  return insightText(parts);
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
    ...insightFacts(before, move)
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
  return { what, insight: insightLine(p), why: why.join(" "), smart: smart.length ? smart.join(" ") : null };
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
    ...(p.insight?.spoiled ?? []),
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

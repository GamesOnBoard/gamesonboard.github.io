import type { PlayerId } from "../../core/game";
import type { SearchResult } from "../../bots/mcts";
import { basePacketNumbers, checkNumbers, list, smartLines, type BasePacket, type MoveText, type StrategyTag } from "../../core/packet";
import {
  applyMove,
  boxName,
  completes,
  greedyTake,
  legalMoves,
  lineName,
  moveRuleIds,
  PLAYER_NAMES,
  safeLines,
  type DotsMove,
  type DotsState,
} from "./engine";

export interface DotsPacket extends BasePacket {
  line: string;
  /** Boxes this line closed (named by their bottom-left dot). */
  claimed: string[];
  /** The mover goes again. */
  again: boolean;
  /** Boxes the opponent can now take in a row (when the turn passes). */
  handsOver: string[];
  /** Lines left that give nothing away. */
  safeLeft: number;
  /** This line used up the last safe line. */
  lastSafe: boolean;
  score: { mine: number; theirs: number };
}

export function buildFactPacket(
  before: DotsState,
  move: DotsMove,
  search: SearchResult<DotsMove>,
  prevMoverWinPct: number,
): DotsPacket {
  const n = before.n;
  const p = before.toMove;
  const foe = (1 - p) as PlayerId;
  const after = applyMove(before, move);
  const legal = legalMoves(before);
  const chosen = search.candidates.find((c) => c.move.line === move.line);
  const winPct = legal.length === 1 || !chosen ? prevMoverWinPct : Math.round(chosen.winRate * 100);
  const claimed = completes(before, move.line);
  const safeBefore = safeLines(before).length;
  const safeAfter = safeLines(after).length;
  return {
    ply: before.ply,
    player: p,
    notation: lineName(n, move.line),
    ruleIds: moveRuleIds(before, move),
    legalMoveCount: legal.length,
    candidates: search.candidates.slice(0, 3).map((c) => ({ notation: lineName(n, c.move.line), winRate: Math.round(c.winRate * 100), visits: c.visits })),
    winPct,
    p0WinPct: p === 0 ? winPct : 100 - winPct,
    swing: winPct - prevMoverWinPct,
    reaction: null,
    keyMoment: false,
    line: lineName(n, move.line),
    claimed: claimed.map((b) => boxName(n, b)),
    again: claimed.length > 0 && after.lines.some((x) => !x),
    handsOver: claimed.length ? [] : greedyTake(after).map((b) => boxName(n, b)),
    safeLeft: safeAfter,
    lastSafe: claimed.length === 0 && safeBefore > 0 && safeAfter === 0,
    score: { mine: after.score[p], theirs: after.score[foe] },
  };
}

const boxes = (k: number) => (k === 1 ? "1 box" : `${k} boxes`);

export function explainMove(p: DotsPacket): MoveText {
  const who = PLAYER_NAMES[p.player];
  const foe = PLAYER_NAMES[1 - p.player];
  let what = `${who} draws ${p.line}.`;
  if (p.claimed.length) {
    what += ` That closes ${p.claimed.length === 1 ? `the box at ${p.claimed[0]}` : `the boxes at ${list(p.claimed)}`}, so ${who} claims ${p.claimed.length === 1 ? "it" : "them"}${p.again ? " and draws again" : ""}.`;
  } else if (p.handsOver.length) {
    what += ` It leaves ${boxes(p.handsOver.length)} for ${foe} to take.`;
  }
  what += ` Score: ${who} ${p.score.mine}, ${foe} ${p.score.theirs}.`;
  const why: string[] = ["A turn means joining two neighbouring dots with a line, across or up and down."];
  if (p.claimed.length) why.push(p.again ? "Closing the fourth side of a box claims it, and the same player must draw again." : "Closing the fourth side of a box claims it.");
  else why.push(`The line closed no box, so the turn passes to ${foe}.`);
  if (p.legalMoveCount === 1) why.push("It was the last line left.");
  const smart = smartLines(p, PLAYER_NAMES);
  return { what, why: why.join(" "), smart: smart.length ? smart.join(" ") : null };
}

export function checkTextAgainstPacket(text: string, p: DotsPacket): string[] {
  const problems = checkNumbers(text, basePacketNumbers(p));
  const allowed = new Set<string>([...p.line.split("-"), ...p.claimed, ...p.handsOver, ...p.candidates.flatMap((c) => c.notation.split("-"))]);
  for (const x of text.match(/\b[a-f][1-6]\b/g) ?? []) if (!allowed.has(x)) problems.push(`dot ${x} is not in the facts`);
  return problems;
}

export function strategyTags(p: DotsPacket): StrategyTag[] {
  const foe = PLAYER_NAMES[1 - p.player];
  const tags: StrategyTag[] = [];
  if (p.legalMoveCount === 1) tags.push({ id: "only", label: "Last line", detail: "Only one line was left to draw." });
  if (p.claimed.length) tags.push({ id: "capture", label: "Claim", detail: `${boxes(p.claimed.length)} for ${PLAYER_NAMES[p.player]}.` });
  if (!p.claimed.length && p.handsOver.length >= 3) {
    tags.push({ id: "risk", label: "Opens a chain", detail: `${foe} can take ${boxes(p.handsOver.length)} in a row. When every line gives something away, the trick is to open the shortest chain first.` });
  } else if (!p.claimed.length && p.handsOver.length > 0) {
    tags.push({ id: "risk", label: "Gives a box", detail: `${foe} can take ${boxes(p.handsOver.length)}. Small gifts are sometimes the price of making ${foe} open a long chain later.` });
  }
  if (p.lastSafe) tags.push({ id: "multi", label: "Last safe line", detail: `There is no safe line left, so ${foe} must now give boxes away.` });
  else if (!p.claimed.length && !p.handsOver.length) {
    tags.push({ id: "safe", label: "Safe line", detail: `Gives no box a third side. ${p.safeLeft === 1 ? "One safe line is" : `${p.safeLeft} safe lines are`} left; whoever runs out first has to open a chain.` });
  }
  if (tags.length === 0) tags.push({ id: "quiet", label: "Draw on", detail: "Keeps the turn going." });
  return tags;
}

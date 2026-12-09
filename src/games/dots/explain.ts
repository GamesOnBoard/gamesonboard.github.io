import type { PlayerId } from "../../core/game";
import { measure, numWord, whyNotWith, type Fact, type WhyRules } from "../../core/why-not";
import type { SearchResult } from "../../bots/mcts";
import { insightText, count } from "../../core/insight";
import { basePacketNumbers, checkNumbers, list, smartLines, type BasePacket, type MoveText, type StrategyTag } from "../../core/packet";
import {
  applyMove,
  boxName,
  boxSides,
  boxesOfLine,
  sidesDrawn,
  completes,
  greedyTake,
  legalMoves,
  lineName,
  moveRuleIds,
  PLAYER_NAMES,
  safeLines,
  type DotsMove,
  type DotsState, dotsEngine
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
  /** What the move changed (see insightFacts). */
  insight?: DotsInsight;
}

export interface DotsInsight {
  /** Sizes of the chains (boxes with two or three sides drawn, joined by undrawn lines), largest first, before and after. */
  chainsBefore: number[];
  chainsAfter: number[];
  /** Boxes nobody has claimed yet, after the move. */
  boxesLeft: number;
}

/** Sizes of the chains on the board: unclaimed boxes with 2 or 3 sides drawn, joined through undrawn shared lines. */
export function chains(s: DotsState): number[] {
  const sides = boxSides(s.n);
  const inChain = (b: number) => {
    const k = sidesDrawn(s, b);
    return k === 2 || k === 3;
  };
  const seen = new Set<number>();
  const sizes: number[] = [];
  for (let b = 0; b < sides.length; b++) {
    if (seen.has(b) || !inChain(b)) continue;
    let size = 0;
    const stack = [b];
    seen.add(b);
    while (stack.length) {
      const x = stack.pop()!;
      size++;
      for (const l of sides[x]) {
        if (s.lines[l]) continue;
        for (const y of boxesOfLine(s.n)[l]) if (y !== x && !seen.has(y) && inChain(y)) { seen.add(y); stack.push(y); }
      }
    }
    sizes.push(size);
  }
  return sizes.sort((a, b) => b - a);
}

const WHY_RULES: WhyRules<DotsState, DotsMove> = {
  turn: (s) => s.toMove,
  moves: legalMoves,
  apply: applyMove,
  result: (s) => dotsEngine.result(s),
  notation: (s, m) => lineName(s.n, m.line),
  names: PLAYER_NAMES,
};

/** Facts to compare moves by: boxes claimed, and boxes handed to the opponent. */
function moveFacts(before: DotsState, move: DotsMove): Fact[] {
  const me = before.toMove;
  const after = applyMove(before, move);
  const boxes = (k: number) => count(k, "box", "boxes");
  const claimed = completes(before, move.line).length;
  const facts: Fact[] = [measure("claims", 80, claimed, "high", (a, p, pn) => (a === 0 ? `It claims no box; ${pn} claims ${boxes(p)}.` : `It claims ${boxes(a)}, against ${numWord(p)} for ${pn}.`))];
  if (after.toMove !== me) {
    const open = boxSides(after.n).filter((_, b) => sidesDrawn(after, b) === 3).length;
    facts.push(measure("gives", 75, open, "low", (a, p, pn) => `It would hand ${PLAYER_NAMES[after.toMove]} ${boxes(a)} to take, against ${numWord(p)} after ${pn}.`));
  } else facts.push(measure("gives", 75, 0, "low", () => ""));
  return facts;
}

/** Why the bot passed over `alt`: the first engine fact that tells it apart from the move played. */
export function whyNot(before: Parameters<typeof WHY_RULES.apply>[0], played: Parameters<typeof WHY_RULES.apply>[1], alt: string): string | null {
  return whyNotWith(WHY_RULES, before, played, alt, moveFacts);
}

/** Engine facts: the chains on the board before and after, and boxes still open. */
export function insightFacts(before: DotsState, move: DotsMove): { insight: DotsInsight } {
  const after = applyMove(before, move);
  const total = boxSides(before.n).length;
  return { insight: { chainsBefore: chains(before), chainsAfter: chains(after), boxesLeft: total - after.score[0] - after.score[1] } };
}

/** Layer 1b: the chains when they matter (no safe lines left, or nearly), and boxes left. */
function insightLine(p: DotsPacket): string | null {
  const ins = p.insight;
  if (!ins || ins.boxesLeft === 0) return null;
  const parts: string[] = [];
  const changed = ins.chainsAfter.join() !== ins.chainsBefore.join();
  if (changed && !p.claimed.length && p.safeLeft <= 1 && ins.chainsAfter.length) {
    const long = ins.chainsAfter.filter((x) => x >= 3).length;
    const words = ["None", "One", "Two", "Three", "Four", "Five", "Six"];
    parts.push(`Chain lengths now: ${ins.chainsAfter.join(", ")}. ${words[long] ?? long} ${long === 1 ? "is" : "are"} long (three boxes or more).`);
  }
  if (p.claimed.length && !p.again) parts.push(`${ins.boxesLeft} box${ins.boxesLeft === 1 ? "" : "es"} left to play for.`);
  return insightText(parts);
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
    ...insightFacts(before, move)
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
  return { what, insight: insightLine(p), why: why.join(" "), smart: smart.length ? smart.join(" ") : null };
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

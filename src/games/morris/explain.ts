import type { PlayerId } from "../../core/game";
import { measure, numWord, whyNotWith, type Fact, type WhyRules } from "../../core/why-not";
import type { SearchResult } from "../../bots/mcts";
import { insightText, count } from "../../core/insight";
import { basePacketNumbers, checkNumbers, list, smartLines, type BasePacket, type MoveText, type StrategyTag } from "../../core/packet";
import {
  applyMove,
  inMill,
  legalMovesInfo,
  millsAt,
  millThreats,
  moveNotation,
  moveRuleIds,
  neighbours,
  onBoard,
  PLAYER_NAMES,
  pointName,
  type MorrisMove,
  type MorrisState,
  type Phase, morrisEngine
} from "./engine";

export interface MorrisPacket extends BasePacket {
  phase: Phase;
  /** The move was a long jump (flying), not a slide. */
  flew: boolean;
  from: string | null;
  to: string;
  removed: string | null;
  /** Mills closed by this move (point names). */
  mills: string[][];
  /** The removal had to spare pieces in mills. */
  protectedSpared: boolean;
  /** Points where the mover can close a mill next turn. */
  threats: string[];
  /** Opponent mill points this move filled or guarded (they could close a mill there before). */
  blocked: string[];
  /** Points where the opponent can close a mill on their next turn. */
  foeThreats: string[];
  /** Mover's pieces on board and in hand after the move. */
  mine: { board: number; hand: number };
  theirs: { board: number; hand: number };
  /** The move left a mill that can be reopened and closed again ("running mill"). */
  opensMill: boolean;
  /** What the move changed (see insightFacts). */
  insight?: MorrisInsight;
}

export interface MorrisInsight {
  /** Opponent's legal moves after the move, and before it (as if it were their turn); null while they still place or fly. */
  foeMoves: number | null;
  foeMovesBefore: number | null;
}

const WHY_RULES: WhyRules<MorrisState, MorrisMove> = {
  turn: (s) => s.toMove,
  moves: (s) => legalMovesInfo(s).moves,
  apply: applyMove,
  result: (s) => morrisEngine.result(s),
  notation: (_s, m) => moveNotation(m),
  names: PLAYER_NAMES,
};

/** Facts to compare moves by: a mill closed, mills the opponent can close next, and the opponent's room. */
function moveFacts(before: MorrisState, move: MorrisMove): Fact[] {
  const n = moveNotation(move);
  const foe = (1 - before.toMove) as PlayerId;
  const after = applyMove(before, move);
  const facts: Fact[] = [];
  if (move.remove >= 0) facts.push({ key: "mill", rank: 80, miss: `It does not close a mill; ${n} does.` });
  const threats = millThreats(after, foe);
  facts.push(measure("foe-mills", 70, threats.length, "low", (a, p, pn) => (p === 0 ? `It would let ${PLAYER_NAMES[foe]} close a mill at ${list(threats.slice(0, 2).map(pointName))} next move; ${pn} leaves none.` : `It would give ${PLAYER_NAMES[foe]} ${count(a, "point", "points")} to close a mill on, against ${numWord(p)} after ${pn}.`)));
  const info = legalMovesInfo(after);
  if (info.phase === "move") facts.push(measure("foe-room", 40, info.moves.length, "low", (a, p, pn) => `It would leave ${PLAYER_NAMES[foe]} ${count(a, "move", "moves")}, against ${numWord(p)} after ${pn}.`, 2));
  return facts;
}

/** Why the bot passed over `alt`: the first engine fact that tells it apart from the move played. */
export function whyNot(before: Parameters<typeof WHY_RULES.apply>[0], played: Parameters<typeof WHY_RULES.apply>[1], alt: string): string | null {
  return whyNotWith(WHY_RULES, before, played, alt, moveFacts);
}

/** Engine facts: how boxed in the opponent is, once they slide. */
export function insightFacts(before: MorrisState, move: MorrisMove): { insight: MorrisInsight } {
  const foe = (1 - before.toMove) as PlayerId;
  const after = applyMove(before, move);
  const slides = (s: MorrisState) => (legalMovesInfo(s).phase === "move" ? legalMovesInfo(s).moves.length : null);
  return { insight: { foeMoves: slides(after), foeMovesBefore: slides({ ...before, toMove: foe }) } };
}

/** Layer 1b: pieces left after a removal, and an opponent running out of moves. */
function insightLine(p: MorrisPacket): string | null {
  const ins = p.insight;
  if (!ins) return null;
  const who = PLAYER_NAMES[p.player];
  const foe = PLAYER_NAMES[1 - p.player];
  const parts: string[] = [];
  if (p.removed) {
    const a = p.mine.board + p.mine.hand;
    const b = p.theirs.board + p.theirs.hand;
    if (b < 3) return null;
    parts.push(a === b ? `Both sides have ${a} pieces.` : `${a > b ? who : foe} leads ${Math.max(a, b)} pieces to ${Math.min(a, b)}.`);
  }
  const n = ins.foeMoves;
  if (n !== null && n > 0 && n <= 3 && n !== ins.foeMovesBefore) {
    parts.push(`${foe} has only ${n === 1 ? "one legal move" : `${n} legal moves`}; a player who cannot move loses.`);
  }
  return insightText(parts);
}

export function buildFactPacket(
  before: MorrisState,
  move: MorrisMove,
  search: SearchResult<MorrisMove>,
  prevMoverWinPct: number,
): MorrisPacket {
  const info = legalMovesInfo(before);
  const after = applyMove(before, move);
  const p = before.toMove;
  const foe = (1 - p) as PlayerId;
  const notation = moveNotation(move);
  const chosen = search.candidates.find((c) => moveNotation(c.move) === notation);
  const winPct = info.moves.length === 1 || !chosen ? prevMoverWinPct : Math.round(chosen.winRate * 100);
  const m = p === 0 ? 1 : 2;
  const mills = move.remove >= 0
    ? (() => {
        const b = before.board.slice();
        if (move.from >= 0) b[move.from] = 0;
        b[move.to] = m;
        return millsAt(b, before.options, move.to, m).map((ln) => ln.map(pointName));
      })()
    : [];
  // Opponent's threats before the move (as if it were their turn) that no longer exist.
  const foeBefore = millThreats({ ...before, toMove: foe }, foe);
  const foeAfter = millThreats(after, foe);
  const blocked = foeBefore.filter((x) => !foeAfter.includes(x)).map(pointName);
  const opensMill = move.from >= 0 && inMill(before.board, before.options, move.from) && move.remove < 0;
  return {
    ply: before.ply,
    player: p,
    notation,
    ruleIds: moveRuleIds(before, move, info),
    legalMoveCount: info.moves.length,
    candidates: search.candidates.slice(0, 3).map((c) => ({ notation: moveNotation(c.move), winRate: Math.round(c.winRate * 100), visits: c.visits })),
    winPct,
    p0WinPct: p === 0 ? winPct : 100 - winPct,
    swing: winPct - prevMoverWinPct,
    reaction: null,
    keyMoment: false,
    phase: info.phase,
    flew: info.phase === "fly" && move.from >= 0 && !neighbours(before.options)[move.from].includes(move.to),
    from: move.from >= 0 ? pointName(move.from) : null,
    to: pointName(move.to),
    removed: move.remove >= 0 ? pointName(move.remove) : null,
    mills,
    protectedSpared: move.remove >= 0 && info.protectedSpared,
    threats: millThreats({ ...after, toMove: p }, p).map(pointName),
    blocked,
    foeThreats: foeAfter.map(pointName),
    mine: { board: onBoard(after, p), hand: after.inHand[p] },
    theirs: { board: onBoard(after, foe), hand: after.inHand[foe] },
    opensMill,
    ...insightFacts(before, move)
  };
}

export function explainMove(p: MorrisPacket): MoveText {
  const who = PLAYER_NAMES[p.player];
  const foe = PLAYER_NAMES[1 - p.player];
  let what: string;
  if (p.phase === "place") what = `${who} places a piece on ${p.to}.`;
  else if (p.flew) what = `${who} flies a piece from ${p.from} to ${p.to}.`;
  else what = `${who} slides a piece from ${p.from} to ${p.to}.`;
  if (p.removed) {
    what += ` That closes a mill (${p.mills.map((ln) => ln.join("-")).join(" and ")}), so ${who} removes ${foe}'s piece on ${p.removed}.`;
  }

  const why: string[] = [];
  if (p.phase === "place") why.push("While pieces remain in hand, a turn means placing one on any empty point.");
  else if (p.flew) why.push(`${who} is down to 3 pieces, so they may fly to any empty point.`);
  else why.push("After placing, a piece slides along a line to a neighbouring empty point.");
  if (p.removed) {
    why.push("Three in a row along a line is a mill, and closing one lets you remove an opposing piece.");
    if (p.protectedSpared) why.push(`${foe}'s pieces inside mills were safe, so ${who} had to pick one outside a mill.`);
  }
  if (p.legalMoveCount === 1) why.push(`This was ${who}'s only legal move.`);

  const smart = smartLines(p, PLAYER_NAMES);
  return { what, insight: insightLine(p), why: why.join(" "), smart: smart.length ? smart.join(" ") : null };
}

export function checkTextAgainstPacket(text: string, p: MorrisPacket): string[] {
  const problems = checkNumbers(text, basePacketNumbers(p));
  const allowed = new Set<string>([
    ...(p.from ? [p.from] : []),
    p.to,
    ...(p.removed ? [p.removed] : []),
    ...p.mills.flat(),
    ...p.threats,
    ...p.blocked,
    ...p.foeThreats,
    ...p.candidates.flatMap((c) => c.notation.split(/[-x]/)),
  ]);
  for (const sq of text.match(/\b[a-g][1-7]\b/g) ?? []) if (!allowed.has(sq)) problems.push(`point ${sq} is not in the facts`);
  return problems;
}

export function strategyTags(p: MorrisPacket): StrategyTag[] {
  const who = PLAYER_NAMES[p.player];
  const foe = PLAYER_NAMES[1 - p.player];
  const tags: StrategyTag[] = [];
  if (p.legalMoveCount === 1) tags.push({ id: "only", label: "Only move", detail: "Every other move was against the rules." });
  if (p.removed) tags.push({ id: "capture", label: "Close a mill", detail: `Removes ${foe}'s piece on ${p.removed}. ${foe} has ${p.theirs.board + p.theirs.hand} pieces left.` });
  if (p.blocked.length) tags.push({ id: "safe", label: "Block", detail: `Stops ${foe} closing a mill at ${list(p.blocked)}.` });
  if (p.threats.length >= 2) {
    tags.push({ id: "multi", label: "Double threat", detail: `${who} can close a mill at ${list(p.threats)}. ${foe} can only block one.` });
  } else if (p.threats.length === 1) {
    tags.push({ id: "threat", label: "Threaten a mill", detail: `${who} can close a mill at ${p.threats[0]} next turn unless ${foe} blocks it.` });
  }
  if (p.flew && !p.removed) tags.push({ id: "king", label: "Fly", detail: `With only three pieces, ${who} may jump to any empty point.` });
  if (p.opensMill) tags.push({ id: "king", label: "Open a mill", detail: "Steps out of a mill so it can step back in and close it again next turn." });
  if (p.foeThreats.length > 0 && !p.removed) {
    tags.push({ id: "risk", label: "Allows a threat", detail: `${foe} can close a mill at ${list(p.foeThreats)}.` });
  }
  if (tags.length === 0) tags.push({ id: "quiet", label: "Build up", detail: p.phase === "place" ? "No mill made, threatened or blocked with this piece." : "No mill made, threatened or blocked this move." });
  return tags;
}

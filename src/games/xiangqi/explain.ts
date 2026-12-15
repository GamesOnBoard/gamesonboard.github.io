import type { PlayerId } from "../../core/game";
import type { SearchResult } from "../../bots/mcts";
import { captureFacts, captureInsight, captureInsightAllowed, captureInsightLine, checkMaterialNumbers, type CaptureInsight, type CaptureRules } from "../../core/capture-insight";
import { whyNotWith, type WhyRules } from "../../core/why-not";
import { basePacketNumbers, checkNumbers, list, smartLines, type BasePacket, type MoveText, type StrategyTag } from "../../core/packet";
import {

  applyMove,
  attacked,

  cellName,


  G,
  generalAt,

  inCheck,
  kindOf,
  legalMoves,
  material,
  moveNotation,
  moveRuleIds,
  PIECE_NAMES,
  PLAYER_NAMES,
  pseudoTargets,

  rowOf,
  S,
  sideOf,
  VALUES,
  type XiangqiMove,
  type XiangqiState, xiangqiEngine
} from "./engine";

export interface XiangqiPacket extends BasePacket {
  from: string;
  to: string;
  piece: string;
  /** Name of the piece taken, or null. */
  captured: string | null;
  check: boolean;
  mate: boolean;
  /** The square of the general that is now in check (or mated). */
  generalSq: string | null;
  /** A soldier stepped across the river with this move. */
  crossed: boolean;
  /** The moved piece can be taken next move at a loss (undefended, or by a cheaper piece). */
  exposed: boolean;
  /** Enemy pieces (square and name) the moved piece now threatens to win. */
  threatens: { sq: string; piece: string }[];
  /** Material for Red and Black after the move, by our rough table. */
  material: number[];
  /** What the move changed, read off the positions before and after it (see insightFacts). */
  insight?: CaptureInsight;
}

const valueOf = (v: number, cell: number) => (kindOf(v) === S && (sideOf(v) === 0 ? rowOf(cell) <= 4 : rowOf(cell) >= 5) ? 2 : VALUES[kindOf(v)]);

const RULES: CaptureRules<XiangqiState, XiangqiMove> = {
  turn: (s) => s.toMove,
  passTo: (s, side) => ({ ...s, toMove: side }),
  moves: legalMoves,
  apply: applyMove,
  from: (m) => m.from,
  to: (m) => m.to,
  at: (s, c) => s.board[c],
  value: (s, c) => (kindOf(s.board[c]) === G ? 0 : valueOf(s.board[c], c)),
  pieceName: (s, c) => PIECE_NAMES[kindOf(s.board[c])],
  defended: (s, c, by) => attacked(s.board, c, by),
  inCheck: (s, side) => inCheck(s.board, side),
  cellName,
  notation: moveNotation,
  material: (s) => [material(s.board, 0), material(s.board, 1)].map((m) => Math.round(m)),
};

/** Engine facts on what a move changes: pieces it saves, leaves open or attacks, and mate threats. */
const WHY_RULES: WhyRules<Parameters<typeof applyMove>[0], Parameters<typeof applyMove>[1]> = {
  turn: (s) => s.toMove,
  moves: legalMoves,
  apply: applyMove,
  result: (s) => xiangqiEngine.result(s),
  notation: moveNotation,
  names: PLAYER_NAMES,
};

/** Why the bot passed over `alt`: the first engine fact that tells it apart from the move played. */
export function whyNot(before: Parameters<typeof applyMove>[0], played: Parameters<typeof applyMove>[1], alt: string): string | null {
  return whyNotWith(WHY_RULES, before, played, alt, (s, m) => captureFacts(RULES, s, m));
}

export function insightFacts(before: XiangqiState, move: XiangqiMove): { insight: CaptureInsight } {
  return { insight: captureInsight(RULES, before, move) };
}

export function buildFactPacket(before: XiangqiState, move: XiangqiMove, search: SearchResult<XiangqiMove>, prevMoverWinPct: number): XiangqiPacket {
  const p = before.toMove;
  const foe = (1 - p) as PlayerId;
  const after = applyMove(before, move);
  const legal = legalMoves(before);
  const chosen = search.candidates.find((c) => c.move.from === move.from && c.move.to === move.to);
  const winPct = legal.length === 1 || !chosen ? prevMoverWinPct : Math.round(chosen.winRate * 100);
  const v = before.board[move.from];
  const k = kindOf(v);
  const taken = before.board[move.to];
  const check = inCheck(after.board, foe);
  const replies = legalMoves(after);
  const mate = check && replies.length === 0;
  let exposed = false;
  if (!mate) {
    const capturers = replies.filter((m) => m.to === move.to).map((m) => valueOf(after.board[m.from], m.from));
    if (capturers.length) {
      const defended = attacked(after.board, move.to, p);
      exposed = !defended || Math.min(...capturers) < valueOf(v, move.to) - 0.5;
    }
  }
  const threatens: { sq: string; piece: string }[] = [];
  if (!mate) {
    for (const t of pseudoTargets(after.board, move.to)) {
      const tv = after.board[t];
      if (tv === 0 || kindOf(tv) === G) continue;
      if (!attacked(after.board, t, foe) || valueOf(tv, t) > valueOf(v, move.to) + 0.5) threatens.push({ sq: cellName(t), piece: PIECE_NAMES[kindOf(tv)] });
    }
  }
  const g = generalAt(after.board, foe);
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
    from: cellName(move.from),
    to: cellName(move.to),
    piece: PIECE_NAMES[k],
    captured: taken ? PIECE_NAMES[kindOf(taken)] : null,
    check,
    mate,
    generalSq: check && g >= 0 ? cellName(g) : null,
    crossed: k === S && (p === 0 ? rowOf(move.from) === 5 && rowOf(move.to) === 4 : rowOf(move.from) === 4 && rowOf(move.to) === 5),
    exposed,
    threatens,
    material: [material(after.board, 0), material(after.board, 1)].map((m) => Math.round(m * 10) / 10),
    ...insightFacts(before, move),
  };
}

const WHY: Record<string, string> = {
  general: "The general moves one point along a line and never leaves the palace.",
  advisor: "An advisor moves one point diagonally and stays inside the palace.",
  elephant: "An elephant moves exactly two points diagonally, cannot jump the point in between, and cannot cross the river.",
  horse: "A horse moves one point straight then one diagonally outward. A piece next to it blocks that direction.",
  chariot: "A chariot moves any distance along a line, like a rook in chess.",
  cannon: "A cannon moves like a chariot, but captures only by jumping over exactly one piece, the screen.",
  soldier: "A soldier steps one point forward. Once across the river it may also step sideways.",
};

export function explainMove(p: XiangqiPacket): MoveText {
  const who = PLAYER_NAMES[p.player];
  let what = `${who} moves a ${p.piece} from ${p.from} to ${p.to}`;
  what += p.captured ? `, capturing ${/^[ae]/.test(p.captured) ? "an" : "a"} ${p.captured}.` : ".";
  if (p.mate) what += " Checkmate.";
  else if (p.check) what += ` The ${PLAYER_NAMES[1 - p.player].toLowerCase()} general on ${p.generalSq} is in check.`;
  if (p.crossed) what += " The soldier has crossed the river.";
  const why: string[] = [WHY[p.piece]];
  if (p.check && !p.mate) why.push("A general in check must be saved at once: move it, block the line, or capture the attacker.");
  if (p.mate) why.push("The general is attacked and no move can save it, so the game is over.");
  if (p.legalMoveCount === 1) why.push(`This was ${who}'s only legal move.`);
  const smart = smartLines(p, PLAYER_NAMES);
  return { what, insight: captureInsightLine(p, PLAYER_NAMES), why: why.join(" "), smart: smart.length ? smart.join(" ") : null };
}

export function checkTextAgainstPacket(text: string, p: XiangqiPacket): string[] {
  const ins = captureInsightAllowed(p.insight, /[a-i](?:10|[1-9])/g);
  const problems = [...checkNumbers(text, basePacketNumbers(p)), ...checkMaterialNumbers(text, ins.numbers)];
  const allowed = new Set<string>([p.from, p.to, p.generalSq ?? "", ...p.threatens.map((t) => t.sq), ...ins.squares, ...p.candidates.flatMap((c) => c.notation.slice(1).split(/[-x]/))]);
  for (const sq of text.match(/\b[a-i](?:10|[1-9])\b/g) ?? []) if (!allowed.has(sq)) problems.push(`square ${sq} is not in the facts`);
  return problems;
}

export function strategyTags(p: XiangqiPacket): StrategyTag[] {
  if (p.mate) return [{ id: "capture", label: "Checkmate", detail: "The general is attacked and cannot escape." }];
  const tags: StrategyTag[] = [];
  if (p.legalMoveCount === 1) tags.push({ id: "only", label: "Only move", detail: "Every other move was against the rules." });
  if (p.check) tags.push({ id: "threat", label: "Check", detail: `Attacks the general on ${p.generalSq}.` });
  if (p.captured) tags.push({ id: "capture", label: "Capture", detail: `Takes a ${p.captured}.` });
  if (p.threatens.length >= 2) tags.push({ id: "multi", label: "Fork", detail: `Attacks two targets at once: ${list(p.threatens.slice(0, 3).map((t) => `the ${t.piece} on ${t.sq}`))}.` });
  else if (p.threatens.length === 1) tags.push({ id: "threat", label: "Attack", detail: `Threatens to win the ${p.threatens[0].piece} on ${p.threatens[0].sq}.` });
  if (p.crossed) tags.push({ id: "safe", label: "Cross the river", detail: "Across the river a soldier can also move sideways and doubles in value." });
  const early = p.ply < 16;
  if (early && p.piece === "cannon" && p.to[0] === "e" && !p.captured) tags.push({ id: "safe", label: "Central cannon", detail: "A cannon on the middle file aims straight at the enemy palace." });
  else if (early && (p.piece === "horse" || p.piece === "chariot" || p.piece === "cannon") && !p.captured && !p.check) tags.push({ id: "safe", label: "Develop", detail: `Brings the ${p.piece} into play.` });
  if ((p.piece === "advisor" || p.piece === "elephant") && !p.captured) tags.push({ id: "safe", label: "Guard the palace", detail: `The ${p.piece} closes a gap near the general.` });
  if (p.exposed) tags.push({ id: "risk", label: "Exposed", detail: `The ${p.piece} on ${p.to} can be taken at a loss next move.` });
  if (p.insight?.mateThreat) tags.push({ id: "threat", label: "Threaten mate", detail: `${p.insight.mateThreat} would be mate next move.` });
  if (p.insight?.stopsMate) tags.push({ id: "safe", label: "Stop a mate", detail: `Takes away ${p.insight.stopsMate}, which was mate.` });
  else if (p.insight?.saved.length && !p.captured && !p.insight.hanging.length) tags.push({ id: "safe", label: "Defend", detail: "Ends a threat to one of its own pieces." });
  if (tags.length === 0 || (tags.length === 1 && tags[0].id === "only")) tags.push({ id: "quiet", label: "Quiet move", detail: "No capture or check: the move repositions a piece." });
  return tags;
}


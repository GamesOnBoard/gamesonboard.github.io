import type { PlayerId } from "../../core/game";
import type { SearchResult } from "../../bots/mcts";
import { captureFacts, captureInsight, captureInsightAllowed, captureInsightLine, checkMaterialNumbers, type CaptureInsight, type CaptureRules } from "../../core/capture-insight";
import { whyNotWith, type WhyRules } from "../../core/why-not";
import { basePacketNumbers, checkNumbers, list, smartLines, type BasePacket, type MoveText, type StrategyTag } from "../../core/packet";
import {
  applyMove,
  attacked,

  cellName,
  inCheck,
  KING,
  kindOf,
  kingAt,
  legalMoves,
  material,
  moveNotation,
  moveRuleIds,
  PIECE_NAMES,
  PLAYER_NAMES,

  targets,
  VALUES,
  type ShogiMove,
  type ShogiState, shogiEngine
} from "./engine";

export interface ShogiPacket extends BasePacket {
  from: string | null;
  to: string;
  piece: string;
  /** Kind dropped from hand, or null. */
  dropped: string | null;
  captured: string | null;
  promoted: string | null;
  check: boolean;
  mate: boolean;
  kingSq: string | null;
  exposed: boolean;
  threatens: { sq: string; piece: string }[];
  /** Pieces in hand after the move: [Sente, Gote]. */
  inHand: number[];
  /** What the move changed, read off the positions before and after it (see insightFacts). */
  insight?: CaptureInsight;
}

const RULES: CaptureRules<ShogiState, ShogiMove> = {
  turn: (s) => s.toMove,
  passTo: (s, side) => ({ ...s, toMove: side }),
  moves: legalMoves,
  apply: applyMove,
  from: (m) => m.from,
  to: (m) => m.to,
  at: (s, c) => s.board[c],
  value: (s, c) => VALUES[kindOf(s.board[c])] ?? 0,
  pieceName: (s, c) => PIECE_NAMES[kindOf(s.board[c])],
  defended: (s, c, by) => attacked(s.board, c, by),
  inCheck: (s, side) => inCheck(s.board, side),
  cellName,
  notation: moveNotation,
  material: (s) => [material(s, 0), material(s, 1)].map((m) => Math.round(m)),
};

/** Engine facts on what a move changes: pieces it saves, leaves open or attacks, and mate threats. */
const WHY_RULES: WhyRules<Parameters<typeof applyMove>[0], Parameters<typeof applyMove>[1]> = {
  turn: (s) => s.toMove,
  moves: legalMoves,
  apply: applyMove,
  result: (s) => shogiEngine.result(s),
  notation: moveNotation,
  names: PLAYER_NAMES,
};

/** Why the bot passed over `alt`: the first engine fact that tells it apart from the move played. */
export function whyNot(before: Parameters<typeof applyMove>[0], played: Parameters<typeof applyMove>[1], alt: string): string | null {
  return whyNotWith(WHY_RULES, before, played, alt, (s, m) => captureFacts(RULES, s, m));
}

export function insightFacts(before: ShogiState, move: ShogiMove): { insight: CaptureInsight } {
  return { insight: captureInsight(RULES, before, move) };
}

export function buildFactPacket(before: ShogiState, move: ShogiMove, search: SearchResult<ShogiMove>, prevMoverWinPct: number): ShogiPacket {
  const p = before.toMove;
  const foe = (1 - p) as PlayerId;
  const after = applyMove(before, move);
  const legal = legalMoves(before);
  const k = (m: ShogiMove) => `${m.from}-${m.to}-${m.promo}-${m.drop}`;
  const chosen = search.candidates.find((c) => k(c.move) === k(move));
  const winPct = legal.length === 1 || !chosen ? prevMoverWinPct : Math.round(chosen.winRate * 100);
  const kind = move.from < 0 ? move.drop : kindOf(before.board[move.from]);
  const newKind = kindOf(after.board[move.to]);
  const check = inCheck(after.board, foe);
  const replies = legalMoves(after);
  const mate = check && replies.length === 0;
  let exposed = false;
  if (!mate && kind !== KING) {
    const capturers = replies.filter((m) => m.from >= 0 && m.to === move.to).map((m) => VALUES[kindOf(after.board[m.from])] || 100);
    if (capturers.length) exposed = !attacked(after.board, move.to, p) || Math.min(...capturers) < VALUES[newKind] - 0.5;
  }
  const threatens: { sq: string; piece: string }[] = [];
  if (!mate && kind !== KING)
    for (const t of targets(after.board, move.to)) {
      const tv = after.board[t];
      if (tv === 0 || kindOf(tv) === KING) continue;
      if (!attacked(after.board, t, foe) || VALUES[kindOf(tv)] > VALUES[newKind] + 0.5) threatens.push({ sq: cellName(t), piece: PIECE_NAMES[kindOf(tv)] });
    }
  const taken = move.from >= 0 ? before.board[move.to] : 0;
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
    from: move.from >= 0 ? cellName(move.from) : null,
    to: cellName(move.to),
    piece: PIECE_NAMES[kind],
    dropped: move.from < 0 ? PIECE_NAMES[move.drop] : null,
    captured: taken ? PIECE_NAMES[kindOf(taken)] : null,
    promoted: move.promo ? PIECE_NAMES[newKind] : null,
    check,
    mate,
    kingSq: check ? cellName(kingAt(after.board, foe)) : null,
    exposed,
    threatens,
    inHand: after.hands.map((h) => h.reduce((a, b) => a + b, 0)),
    ...insightFacts(before, move),
  };
}

const WHY: Record<string, string> = {
  pawn: "A pawn moves one square straight forward, and captures the same way.",
  lance: "A lance moves any number of squares straight forward.",
  knight: "A knight jumps two squares forward and one to the side. It can only move forward.",
  silver: "A silver general moves one square diagonally, or one square straight forward.",
  gold: "A gold general moves one square in any direction except diagonally backward.",
  bishop: "A bishop moves any distance diagonally.",
  rook: "A rook moves any distance along a rank or file.",
  king: "The king moves one square in any direction.",
  tokin: "A promoted pawn (tokin) moves like a gold general.",
  "promoted lance": "A promoted lance moves like a gold general.",
  "promoted knight": "A promoted knight moves like a gold general.",
  "promoted silver": "A promoted silver moves like a gold general.",
  horse: "A horse (promoted bishop) moves like a bishop, or one square straight in any direction.",
  dragon: "A dragon (promoted rook) moves like a rook, or one square diagonally.",
};

export function explainMove(p: ShogiPacket): MoveText {
  const who = PLAYER_NAMES[p.player];
  let what: string;
  if (p.dropped) what = `${who} drops a ${p.dropped} from hand onto ${p.to}.`;
  else {
    what = `${who} moves a ${p.piece} from ${p.from} to ${p.to}`;
    what += p.captured ? `, capturing a ${p.captured}. It goes into ${who}'s hand.` : ".";
    if (p.promoted) what += ` It promotes to a ${p.promoted}.`;
  }
  if (p.mate) what += " Checkmate.";
  else if (p.check) what += ` The ${PLAYER_NAMES[1 - p.player]} king on ${p.kingSq} is in check.`;
  const why: string[] = [];
  if (p.dropped) why.push("Instead of moving, a player may put a captured piece back on any empty square as their own. A pawn may not be dropped on a file that already has one of your unpromoted pawns, or to give checkmate at once.");
  else why.push(WHY[p.piece]);
  if (p.captured && !p.dropped) why.push("Captured pieces change sides: they wait in the captor's hand to be dropped later.");
  if (p.promoted) why.push("A piece may promote when it moves into, within or out of the far three ranks.");
  if (p.mate) why.push("The king is in check and nothing can save it, so the game is over.");
  else if (p.check) why.push("A king in check must escape at once: move, block (a drop counts) or capture the attacker.");
  if (p.legalMoveCount === 1) why.push(`This was ${who}'s only legal move.`);
  const smart = smartLines(p, PLAYER_NAMES);
  return { what, insight: captureInsightLine(p, PLAYER_NAMES), why: why.join(" "), smart: smart.length ? smart.join(" ") : null };
}

export function checkTextAgainstPacket(text: string, p: ShogiPacket): string[] {
  const ins = captureInsightAllowed(p.insight, /[1-9][a-i]/g);
  const problems = [...checkNumbers(text, [...basePacketNumbers(p), ...p.inHand]), ...checkMaterialNumbers(text, ins.numbers)];
  const allowed = new Set<string>([p.from ?? "", p.to, p.kingSq ?? "", ...p.threatens.map((t) => t.sq), ...ins.squares]);
  for (const c of p.candidates) for (const m of c.notation.match(/[1-9][a-i]/g) ?? []) allowed.add(m);
  for (const sq of text.match(/\b[1-9][a-i]\b/g) ?? []) if (!allowed.has(sq)) problems.push(`square ${sq} is not in the facts`);
  return problems;
}

export function strategyTags(p: ShogiPacket): StrategyTag[] {
  if (p.mate) return [{ id: "capture", label: "Checkmate", detail: "The king is in check and cannot escape." }];
  const tags: StrategyTag[] = [];
  if (p.legalMoveCount === 1) tags.push({ id: "only", label: "Only move", detail: "Every other move was against the rules." });
  if (p.check) tags.push({ id: "threat", label: "Check", detail: `Attacks the king on ${p.kingSq}.` });
  if (p.captured) tags.push({ id: "capture", label: "Capture", detail: `Takes a ${p.captured}, which can be dropped later.` });
  if (p.promoted) tags.push({ id: "capture", label: "Promotion", detail: `The ${p.piece} becomes a ${p.promoted}.` });
  if (p.dropped) tags.push({ id: "threat", label: "Drop", detail: `Puts a ${p.dropped} from hand straight into play.` });
  if (p.threatens.length >= 2) tags.push({ id: "multi", label: "Fork", detail: `Attacks ${list(p.threatens.slice(0, 3).map((t) => `the ${t.piece} on ${t.sq}`))} at once.` });
  else if (p.threatens.length === 1) tags.push({ id: "threat", label: "Attack", detail: `Threatens to win the ${p.threatens[0].piece} on ${p.threatens[0].sq}.` });
  if (p.piece === "rook" && !p.dropped && !p.captured && p.ply < 30 && p.from === (p.player === 0 ? "2h" : "8b") && p.to[1] === p.from[1])
    tags.push({ id: "safe", label: "Swing the rook", detail: "A ranging rook: the rook moves across to fight on another file, and the king will castle on the side it left." });
  if (!p.dropped && !p.captured && p.ply < 30 && (p.piece === "gold" || p.piece === "silver" || p.piece === "king")) tags.push({ id: "safe", label: "Build a castle", detail: "Golds and silvers gather around the king to shield it." });
  if (p.exposed) tags.push({ id: "risk", label: "Exposed", detail: `The ${p.promoted ?? p.piece} on ${p.to} can be taken at a loss next move.` });
  if (p.insight?.mateThreat) tags.push({ id: "threat", label: "Threaten mate", detail: `${p.insight.mateThreat} would be mate next move.` });
  if (p.insight?.stopsMate) tags.push({ id: "safe", label: "Stop a mate", detail: `Takes away ${p.insight.stopsMate}, which was mate.` });
  else if (p.insight?.saved.length && !p.captured && !p.insight.hanging.length) tags.push({ id: "safe", label: "Defend", detail: "Ends a threat to one of its own pieces." });
  if (tags.length === 0 || (tags.length === 1 && tags[0].id === "only")) tags.push({ id: "quiet", label: "Quiet move", detail: "No capture, check or drop: the move repositions a piece." });
  return tags;
}

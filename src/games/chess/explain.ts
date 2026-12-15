import type { PlayerId } from "../../core/game";
import type { SearchResult } from "../../bots/mcts";
import { basePacketNumbers, checkNumbers, list, smartLines, type BasePacket, type MoveText, type StrategyTag } from "../../core/packet";
import { captureFacts, captureInsight, captureInsightAllowed, captureInsightLine, checkMaterialNumbers, type CaptureInsight, type CaptureRules } from "../../core/capture-insight";
import { whyNotWith, type WhyRules } from "../../core/why-not";
import {
  applyMove,
  attacked,
  cellName,
  inCheck,
  isCapture,
  K,
  kindOf,
  kingAt,
  legalMoves,
  material,
  moveNotation,
  moveRuleIds,
  P,
  PIECE_NAMES,
  PLAYER_NAMES,
  sideOf,
  VALUES,
  type ChessMove,
  type ChessState, chessEngine
} from "./engine";

export interface ChessPacket extends BasePacket {
  from: string;
  to: string;
  piece: string;
  captured: string | null;
  castle: "king" | "queen" | null;
  enPassant: boolean;
  promo: string | null;
  check: boolean;
  mate: boolean;
  /** Square of the king now in check, or null. */
  kingSq: string | null;
  /** The moved piece can be taken at a loss next move. */
  exposed: boolean;
  /** Enemy pieces (square and name) the moved piece now attacks and could win. */
  threatens: { sq: string; piece: string }[];
  material: number[];
  /** What the move changed, read off the positions before and after it (see insightFacts). */
  insight?: CaptureInsight;
}

/** Squares a piece on `from` attacks (captures included), on board `b`. */
function attacksFrom(b: number[], from: number): number[] {
  const out: number[] = [];
  const side = sideOf(b[from]);
  for (let t = 0; t < 64; t++) {
    if (t === from || b[t] === 0 || sideOf(b[t]) === side) continue;
    // Test by asking whether `t` is attacked once every other piece of ours is removed.
    const only = b.map((v, i) => (i === from || v === 0 || sideOf(v) !== side ? v : 0));
    if (attacked(only, t, side)) out.push(t);
  }
  return out;
}

const RULES: CaptureRules<ChessState, ChessMove> = {
  turn: (s) => s.toMove,
  passTo: (s, side) => ({ ...s, toMove: side, ep: -1 }),
  moves: legalMoves,
  apply: applyMove,
  from: (m) => m.from,
  to: (m) => m.to,
  at: (s, c) => s.board[c],
  value: (s, c) => VALUES[kindOf(s.board[c])],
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
  result: (s) => chessEngine.result(s),
  notation: moveNotation,
  names: PLAYER_NAMES,
};

/** Why the bot passed over `alt`: the first engine fact that tells it apart from the move played. */
export function whyNot(before: Parameters<typeof applyMove>[0], played: Parameters<typeof applyMove>[1], alt: string): string | null {
  return whyNotWith(WHY_RULES, before, played, alt, (s, m) => captureFacts(RULES, s, m));
}

export function insightFacts(before: ChessState, move: ChessMove): { insight: CaptureInsight } {
  return { insight: captureInsight(RULES, before, move) };
}

export function buildFactPacket(before: ChessState, move: ChessMove, search: SearchResult<ChessMove>, prevMoverWinPct: number): ChessPacket {
  const p = before.toMove;
  const foe = (1 - p) as PlayerId;
  const after = applyMove(before, move);
  const legal = legalMoves(before);
  const chosen = search.candidates.find((c) => c.move.from === move.from && c.move.to === move.to && c.move.promo === move.promo);
  const winPct = legal.length === 1 || !chosen ? prevMoverWinPct : Math.round(chosen.winRate * 100);
  const v = before.board[move.from];
  const k = kindOf(v);
  const ep = k === P && move.to === before.ep;
  const takenKind = ep ? P : kindOf(before.board[move.to]);
  const check = inCheck(after.board, foe);
  const replies = legalMoves(after);
  const mate = check && replies.length === 0;
  const valueAfter = VALUES[move.promo || k];
  let exposed = false;
  if (!mate && k !== K) {
    const capturers = replies.filter((m) => m.to === move.to).map((m) => VALUES[kindOf(after.board[m.from])] || 100);
    if (capturers.length) exposed = !attacked(after.board, move.to, p) || Math.min(...capturers) < valueAfter - 0.5;
  }
  const threatens: { sq: string; piece: string }[] = [];
  if (!mate && k !== K)
    for (const t of attacksFrom(after.board, move.to)) {
      const tk = kindOf(after.board[t]);
      if (tk === K) continue;
      if (!attacked(after.board, t, foe) || VALUES[tk] > valueAfter + 0.5) threatens.push({ sq: cellName(t), piece: PIECE_NAMES[tk] });
    }
  const castle = k === K && Math.abs(move.to - move.from) === 2 ? (move.to > move.from ? "king" : "queen") : null;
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
    captured: isCapture(before, move) ? PIECE_NAMES[takenKind] : null,
    castle,
    enPassant: ep,
    promo: move.promo ? PIECE_NAMES[move.promo] : null,
    check,
    mate,
    kingSq: check ? cellName(kingAt(after.board, foe)) : null,
    exposed,
    threatens,
    material: [material(after.board, 0), material(after.board, 1)].map((m) => Math.round(m)),
    ...insightFacts(before, move),
  };
}

const WHY: Record<string, string> = {
  pawn: "A pawn moves one square forward, or two from its starting square, and captures one square diagonally forward.",
  knight: "A knight jumps in an L: two squares one way and one square to the side. It is the only piece that jumps.",
  bishop: "A bishop moves any distance diagonally.",
  rook: "A rook moves any distance along a rank or file.",
  queen: "A queen moves any distance in a straight line, along ranks, files or diagonals.",
  king: "The king moves one square in any direction, and may never move into check.",
};

export function explainMove(p: ChessPacket): MoveText {
  const who = PLAYER_NAMES[p.player];
  let what: string;
  if (p.castle) what = `${who} castles ${p.castle} side.`;
  else {
    what = `${who} moves a ${p.piece} from ${p.from} to ${p.to}`;
    what += p.captured ? `, capturing a ${p.captured}${p.enPassant ? " en passant" : ""}.` : ".";
    if (p.promo) what += ` The pawn is promoted to a ${p.promo}.`;
  }
  if (p.mate) what += " Checkmate.";
  else if (p.check) what += ` The ${PLAYER_NAMES[1 - p.player].toLowerCase()} king on ${p.kingSq} is in check.`;
  const why: string[] = [];
  if (p.castle) why.push("Castling moves the king two squares toward a rook and puts that rook on the other side of the king. Neither piece may have moved, the squares between must be empty, and the king may not be in check, pass through check or land in check.");
  else why.push(WHY[p.piece]);
  if (p.enPassant) why.push("En passant: a pawn that has just moved two squares past an enemy pawn can be captured as if it had moved only one.");
  if (p.promo) why.push("A pawn that reaches the far rank must be promoted, usually to a queen.");
  if (p.mate) why.push("The king is in check and no move can get it out, so the game is over.");
  else if (p.check) why.push("A king in check must get out of it at once: move, block or capture the attacker.");
  if (p.legalMoveCount === 1) why.push(`This was ${who}'s only legal move.`);
  const smart = smartLines(p, PLAYER_NAMES);
  return { what, insight: captureInsightLine(p, PLAYER_NAMES), why: why.join(" "), smart: smart.length ? smart.join(" ") : null };
}

export function checkTextAgainstPacket(text: string, p: ChessPacket): string[] {
  const ins = captureInsightAllowed(p.insight, /[a-h][1-8]/g);
  const problems = [...checkNumbers(text, basePacketNumbers(p)), ...checkMaterialNumbers(text, ins.numbers)];
  const allowed = new Set<string>([p.from, p.to, p.kingSq ?? "", ...p.threatens.map((t) => t.sq), ...ins.squares]);
  for (const c of p.candidates) for (const m of c.notation.match(/[a-h][1-8]/g) ?? []) allowed.add(m);
  for (const sq of text.match(/\b[a-h][1-8]\b/g) ?? []) if (!allowed.has(sq)) problems.push(`square ${sq} is not in the facts`);
  return problems;
}

export function strategyTags(p: ChessPacket): StrategyTag[] {
  if (p.mate) return [{ id: "capture", label: "Checkmate", detail: "The king is in check and cannot escape." }];
  const tags: StrategyTag[] = [];
  if (p.legalMoveCount === 1) tags.push({ id: "only", label: "Only move", detail: "Every other move was against the rules." });
  if (p.check) tags.push({ id: "threat", label: "Check", detail: `Attacks the king on ${p.kingSq}.` });
  if (p.captured) tags.push({ id: "capture", label: "Capture", detail: `Takes a ${p.captured}.` });
  if (p.promo) tags.push({ id: "capture", label: "Promotion", detail: `The pawn becomes a ${p.promo}.` });
  if (p.threatens.length >= 2) tags.push({ id: "multi", label: "Fork", detail: `Attacks ${list(p.threatens.slice(0, 3).map((t) => `the ${t.piece} on ${t.sq}`))} at once.` });
  else if (p.threatens.length === 1) tags.push({ id: "threat", label: "Attack", detail: `Threatens to win the ${p.threatens[0].piece} on ${p.threatens[0].sq}.` });
  if (p.castle) tags.push({ id: "safe", label: "King safety", detail: "Castling tucks the king away and brings a rook toward the centre." });
  const early = p.ply < 20;
  if (early && !p.captured && !p.check && !p.castle) {
    if ((p.piece === "knight" || p.piece === "bishop") && (p.from[1] === "1" || p.from[1] === "8")) tags.push({ id: "safe", label: "Develop", detail: `Brings the ${p.piece} off the back rank.` });
    else if (p.piece === "pawn" && (p.to === "e4" || p.to === "d4" || p.to === "e5" || p.to === "d5")) tags.push({ id: "safe", label: "Take the centre", detail: "A centre pawn controls key squares and opens lines for the pieces." });
    else if (p.piece === "queen" && p.ply < 10) tags.push({ id: "risk", label: "Early queen", detail: "An early queen can be chased by smaller pieces, losing time." });
  }
  if (p.piece === "pawn" && !p.captured && !p.promo && (p.player === 0 ? p.to[1] >= "6" : p.to[1] <= "3")) tags.push({ id: "threat", label: "Push the pawn", detail: "An advanced pawn heads for promotion." });
  if (p.piece === "king" && !p.castle && !p.check && Math.max(...p.material) <= 16 && "cdef".includes(p.to[0]) && "3456".includes(p.to[1]))
    tags.push({ id: "safe", label: "Active king", detail: "With most pieces traded, the king is safe to walk to the centre, where it supports pawns and attacks enemy ones." });
  if (p.exposed) tags.push({ id: "risk", label: "Exposed", detail: `The ${p.promo ?? p.piece} on ${p.to} can be taken at a loss next move.` });
  if (p.insight?.mateThreat) tags.push({ id: "threat", label: "Threaten mate", detail: `${p.insight.mateThreat} would be mate next move.` });
  if (p.insight?.stopsMate) tags.push({ id: "safe", label: "Stop a mate", detail: `Takes away ${p.insight.stopsMate}, which was mate.` });
  else if (p.insight?.saved.length && !p.captured && !p.insight.hanging.length) tags.push({ id: "safe", label: "Defend", detail: "Ends a threat to one of its own pieces." });
  if (tags.length === 0 || (tags.length === 1 && tags[0].id === "only")) tags.push({ id: "quiet", label: "Quiet move", detail: "No capture or check: the move repositions a piece." });
  return tags;
}

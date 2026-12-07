import type { PlayerId } from "../../core/game";
import type { SearchResult } from "../../bots/mcts";
import { basePacketNumbers, checkNumbers, list, smartLines, type BasePacket, type MoveText, type StrategyTag } from "../../core/packet";
import {
  applyMove,
  corners,
  count,
  flipsFor,
  inOpening,
  isEdge,
  legalMoves,
  mark,
  moveNotation,
  moveRuleIds,
  placements,
  PLAYER_NAMES,
  squareName,
  xSquareCorner,
  type ReversiMove,
  type ReversiState,
} from "./engine";

export interface ReversiPacket extends BasePacket {
  pass: boolean;
  opening: boolean;
  square: string | null;
  flipped: string[];
  /** Number of directions in which discs flipped. */
  lines: number;
  corner: boolean;
  edge: boolean;
  /** Corner next to this X-square, when that corner was still empty. */
  xCorner: string | null;
  /** Corners the opponent can now take on their turn. */
  givesCorners: string[];
  /** Legal placements the opponent has after the move. */
  foeMoves: number;
  /** The opponent has no placement and must pass. */
  foePasses: boolean;
  discs: { mine: number; theirs: number };
}

export function buildFactPacket(
  before: ReversiState,
  move: ReversiMove,
  search: SearchResult<ReversiMove>,
  prevMoverWinPct: number,
): ReversiPacket {
  const n = before.n;
  const p = before.toMove;
  const foe = (1 - p) as PlayerId;
  const after = applyMove(before, move);
  const legal = legalMoves(before);
  const notation = moveNotation(before, move);
  const chosen = search.candidates.find((c) => c.move.sq === move.sq);
  const winPct = legal.length === 1 || !chosen ? prevMoverWinPct : Math.round(chosen.winRate * 100);
  const opening = move.sq >= 0 && inOpening(before);
  const runs = move.sq >= 0 && !opening ? flipsFor(before.board, n, move.sq, mark(p)) : [];
  const foeSqs = placements(after, foe);
  const xc = move.sq >= 0 ? xSquareCorner(n, move.sq) : null;
  return {
    ply: before.ply,
    player: p,
    notation,
    ruleIds: moveRuleIds(before, move),
    legalMoveCount: legal.length,
    candidates: search.candidates.slice(0, 3).map((c) => ({ notation: moveNotation(before, c.move), winRate: Math.round(c.winRate * 100), visits: c.visits })),
    winPct,
    p0WinPct: p === 0 ? winPct : 100 - winPct,
    swing: winPct - prevMoverWinPct,
    reaction: null,
    keyMoment: false,
    pass: move.sq < 0,
    opening,
    square: move.sq >= 0 ? squareName(n, move.sq) : null,
    flipped: runs.flat().map((x) => squareName(n, x)),
    lines: runs.length,
    corner: move.sq >= 0 && corners(n).includes(move.sq),
    edge: move.sq >= 0 && isEdge(n, move.sq),
    xCorner: xc !== null && before.board[xc] === 0 ? squareName(n, xc) : null,
    givesCorners: inOpening(after) ? [] : corners(n).filter((c) => foeSqs.includes(c)).map((c) => squareName(n, c)),
    foeMoves: foeSqs.length,
    foePasses: !inOpening(after) && foeSqs.length === 0 && placements(after, p).length > 0,
    discs: { mine: count(after, p), theirs: count(after, foe) },
  };
}

export function explainMove(p: ReversiPacket): MoveText {
  const who = PLAYER_NAMES[p.player];
  const foe = PLAYER_NAMES[1 - p.player];
  if (p.pass) {
    return {
      what: `${who} has no legal square and passes.`,
      why: "A player who cannot flip anything must pass, and the other player moves again.",
      smart: null,
    };
  }
  let what: string;
  if (p.opening) what = `${who} places a disc on ${p.square}, one of the four centre squares.`;
  else {
    const k = p.flipped.length;
    what = `${who} places a disc on ${p.square} and flips ${k === 1 ? "1 disc" : `${k} discs`}${p.lines > 1 ? ` along ${p.lines} lines` : ""}.`;
  }
  what += ` ${who} now has ${p.discs.mine === 1 ? "1 disc" : `${p.discs.mine} discs`}, ${foe} has ${p.discs.theirs}.`;

  const why: string[] = [];
  if (p.opening) why.push("Until the four centre squares are filled, each disc goes on one of them and nothing flips.");
  else {
    why.push(`The disc on ${p.square} traps ${foe}'s discs in a straight line against another ${who} disc, so every trapped disc flips.`);
  }
  if (p.legalMoveCount === 1) why.push(`This was ${who}'s only legal square.`);

  const smart = smartLines(p, PLAYER_NAMES);
  return { what, why: why.join(" "), smart: smart.length ? smart.join(" ") : null };
}

export function checkTextAgainstPacket(text: string, p: ReversiPacket): string[] {
  const problems = checkNumbers(text, basePacketNumbers(p));
  const allowed = new Set<string>([
    ...(p.square ? [p.square] : []),
    ...p.flipped,
    ...p.givesCorners,
    ...(p.xCorner ? [p.xCorner] : []),
    ...p.candidates.map((c) => c.notation),
  ]);
  for (const sq of text.match(/\b[a-h][1-8]\b/g) ?? []) if (!allowed.has(sq)) problems.push(`square ${sq} is not in the facts`);
  return problems;
}

export function strategyTags(p: ReversiPacket): StrategyTag[] {
  const foe = PLAYER_NAMES[1 - p.player];
  const tags: StrategyTag[] = [];
  if (p.pass) return [{ id: "only", label: "Forced pass", detail: "No square flips anything, so the turn passes." }];
  if (p.legalMoveCount === 1) tags.push({ id: "only", label: "Only move", detail: "Every other square was against the rules." });
  if (p.corner) tags.push({ id: "king", label: "Take a corner", detail: `A disc on ${p.square} can never be flipped back, and it anchors two edges.` });
  if (p.foePasses) tags.push({ id: "multi", label: "Forces a pass", detail: `${foe} has no legal square and must pass, so the move comes straight back.` });
  else if (!p.opening && p.foeMoves <= 3) tags.push({ id: "threat", label: "Squeeze", detail: `${foe} is left with only ${p.foeMoves === 1 ? "one legal square" : `${p.foeMoves} legal squares`}. Fewer choices often means only bad ones.` });
  if (p.givesCorners.length) tags.push({ id: "risk", label: "Gives up a corner", detail: `${foe} can now take ${list(p.givesCorners)}.` });
  else if (p.xCorner) tags.push({ id: "risk", label: "Next to an empty corner", detail: `Discs diagonal to an empty corner often hand that corner (${p.xCorner}) to the opponent later.` });
  if (!p.corner && p.edge && !p.givesCorners.length) tags.push({ id: "safe", label: "Edge disc", detail: "Edge discs can only be flipped along the edge, so they are harder to lose." });
  if (!p.opening && p.flipped.length <= 2 && !p.corner && !p.givesCorners.length && !p.xCorner) {
    tags.push({ id: "quiet", label: "Quiet move", detail: "Flips few discs. Strong players often prefer this early on: fewer discs means fewer targets and more choices later." });
  }
  if (!p.opening && p.flipped.length >= 6) tags.push({ id: "capture", label: "Big flip", detail: `${p.flipped.length} discs change colour. Count matters most at the very end; earlier, big flips can open up squares for ${foe}.` });
  if (tags.length === 0) tags.push({ id: "quiet", label: "Build up", detail: p.opening ? "Sets the shape of the centre." : "A steady move that keeps options open." });
  return tags;
}

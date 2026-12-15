import type { PlayerId } from "../../core/game";
import { measure, numWord, whyNotWith, type Fact, type WhyRules } from "../../core/why-not";
import type { SearchResult } from "../../bots/mcts";
import { insightText, count as words } from "../../core/insight";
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
  type ReversiState, reversiEngine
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
  /** What the move changed (see insightFacts). */
  insight?: ReversiInsight;
}

export interface ReversiInsight {
  /** Legal squares the opponent had before this move (if it were their turn) and has now. */
  foeMovesBefore: number;
  /** Legal squares the mover would have next if it were their turn again. */
  myMovesAfter: number;
  /** Discs that can never be flipped again, after the move: mover, opponent. */
  stable: { mine: number; theirs: number };
  /** The mover's stable discs before the move. */
  stableBefore: number;
}

const AXES = [[0, 1], [1, 0], [1, 1], [1, -1]];

/**
 * Discs that can never be flipped: on every line through it, the disc either
 * touches the board edge or a stable disc of its own colour, or the whole line
 * is full. Grows from the corners until nothing changes; it never counts a
 * disc that could still flip.
 */
export function stableDiscs(board: ArrayLike<number>, n: number): boolean[] {
  const stable = new Array<boolean>(n * n).fill(false);
  const at = (r: number, c: number) => (r < 0 || r >= n || c < 0 || c >= n ? -1 : r * n + c);
  const full = (r: number, c: number, dr: number, dc: number) => {
    for (const sgn of [1, -1]) for (let k = 1; ; k++) {
      const x = at(r + sgn * dr * k, c + sgn * dc * k);
      if (x < 0) break;
      if (board[x] === 0) return false;
    }
    return true;
  };
  for (let changed = true; changed; ) {
    changed = false;
    for (let sq = 0; sq < n * n; sq++) {
      if (stable[sq] || board[sq] === 0) continue;
      const r = Math.floor(sq / n);
      const c = sq % n;
      const ok = AXES.every(([dr, dc]) => {
        const a = at(r + dr, c + dc);
        const b = at(r - dr, c - dc);
        const anchored = (x: number) => x < 0 || (stable[x] && board[x] === board[sq]);
        return anchored(a) || anchored(b) || full(r, c, dr, dc);
      });
      if (ok) stable[sq] = changed = true;
    }
  }
  return stable;
}

function stableCount(board: ArrayLike<number>, n: number, m: number): number {
  const st = stableDiscs(board, n);
  let k = 0;
  for (let i = 0; i < n * n; i++) if (st[i] && board[i] === m) k++;
  return k;
}

const WHY_RULES: WhyRules<ReversiState, ReversiMove> = {
  turn: (s) => s.toMove,
  moves: legalMoves,
  apply: applyMove,
  result: (s) => reversiEngine.result(s),
  notation: moveNotation,
  names: PLAYER_NAMES,
};

/** Facts to compare moves by: corners taken or handed over, mobility and stable discs. */
function moveFacts(before: ReversiState, move: ReversiMove): Fact[] {
  const n = moveNotation(before, move);
  const me = before.toMove;
  const foe = (1 - me) as PlayerId;
  const after = applyMove(before, move);
  const cs = corners(before.n);
  const facts: Fact[] = [];
  if (cs.includes(move.sq)) facts.push({ key: "corner", rank: 75, miss: `It does not take a corner; ${n} does.` });
  for (const c of placements(after, foe).filter((x) => cs.includes(x) && !placements({ ...before, toMove: foe }, foe).includes(x)))
    facts.push({ key: `gives:${c}`, rank: 70, bad: `It would let ${PLAYER_NAMES[foe]} take the corner ${squareName(before.n, c)}.` });
  const sq = (k: number) => words(k, "square", "squares");
  facts.push(measure("foe-moves", 50, placements(after, foe).length, "low", (a, p, pn) => `It would give ${PLAYER_NAMES[foe]} ${sq(a)} to choose from next turn, against ${numWord(p)} after ${pn}.`, 2));
  facts.push(measure("stable", 45, stableCount(after.board, after.n, mark(me)), "high", (a, p, pn) => `It would leave ${PLAYER_NAMES[me]} ${words(a, "disc", "discs")} that can never be flipped, against ${numWord(p)} after ${pn}.`));
  return facts;
}

/** Why the bot passed over `alt`: the first engine fact that tells it apart from the move played. */
export function whyNot(before: Parameters<typeof WHY_RULES.apply>[0], played: Parameters<typeof WHY_RULES.apply>[1], alt: string): string | null {
  return whyNotWith(WHY_RULES, before, played, alt, moveFacts);
}

/** Engine facts: mobility on both sides, and discs that can no longer flip. */
export function insightFacts(before: ReversiState, move: ReversiMove): { insight: ReversiInsight } {
  const p = before.toMove;
  const foe = (1 - p) as PlayerId;
  const after = applyMove(before, move);
  return {
    insight: {
      foeMovesBefore: placements(before, foe).length,
      myMovesAfter: placements(after, p).length,
      stable: { mine: stableCount(after.board, after.n, mark(p)), theirs: stableCount(after.board, after.n, mark(foe)) },
      stableBefore: stableCount(before.board, before.n, mark(p)),
    },
  };
}

/** Layer 1b: mobility and stable discs, in plain words. */
function insightLine(p: ReversiPacket): string | null {
  const ins = p.insight;
  if (!ins || p.pass || p.opening || p.foePasses || (p.foeMoves === 0 && ins.myMovesAfter === 0)) return null;
  const who = PLAYER_NAMES[p.player];
  const foe = PLAYER_NAMES[1 - p.player];
  const parts: string[] = [];
  if (ins.stable.mine > ins.stableBefore) {
    parts.push(`${who} now has ${ins.stable.mine} disc${ins.stable.mine === 1 ? "" : "s"} that can never be flipped, ${foe} ${ins.stable.theirs}.`);
  }
  // Mobility only when one side has at least twice the other's choices, and only when that is new.
  const favours = (mine: number, theirs: number) =>
    Math.max(mine, theirs) >= 2 * Math.min(mine, theirs) && Math.abs(mine - theirs) >= 4 ? (mine > theirs ? 1 : -1) : 0;
  const a = ins.myMovesAfter;
  const b = p.foeMoves;
  const now = favours(a, b);
  if (now !== 0 && now !== favours(p.legalMoveCount, ins.foeMovesBefore)) {
    const [hi, lo, n1, n2] = now > 0 ? [who, foe, a, b] : [foe, who, b, a];
    parts.push(`Mobility now favours ${hi}: ${n1} squares to choose from on a turn, against ${n2} for ${lo}.`);
  }
  return insightText(parts);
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
    ...insightFacts(before, move)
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
  return { what, insight: insightLine(p), why: why.join(" "), smart: smart.length ? smart.join(" ") : null };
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
  if (tags.length === 0) tags.push({ id: "quiet", label: "Build up", detail: p.opening ? "An opening move in the centre area." : "No corner or edge square, and only a few discs flipped." });
  return tags;
}

import type { PlayerId } from "../../core/game";
import type { SearchResult } from "../../bots/mcts";
import { insightText, standingLine } from "../../core/insight";
import { whyNotWith, type Fact, type WhyRules } from "../../core/why-not";
import {
  applyMove,
  checkersEngine,
  countPieces,
  isKing,
  legalMovesInfo,
  moveNotation,
  moveRuleIds,
  PLAYER_NAMES,
  squareName,
  type CheckersMove,
  type CheckersState,
} from "./engine";

/**
 * The fact packet: everything the explanation is allowed to say about a move,
 * built by code from the engine and the search. Templates (version 1) or a
 * local model (version 2) only turn these facts into words.
 */
export interface FactPacket {
  ply: number;
  player: PlayerId;
  notation: string;
  pieceKind: "man" | "king";
  from: string;
  to: string;
  via: string[];
  captured: Array<{ square: string; kind: "man" | "king" }>;
  promotes: boolean;
  ruleIds: string[];
  legalMoveCount: number;
  /** Captures were mandatory and a capture was available, so plain moves were not allowed. */
  forcedCapture: boolean;
  /** The longest-capture rule ruled out shorter captures. */
  longestApplied: boolean;
  /** Top candidates the bot considered, best first. */
  candidates: Array<{ notation: string; winRate: number; visits: number }>;
  /** Mover's estimated chance to win after this move, 0..100. */
  winPct: number;
  /** Dark's (player 0's) estimated chance to win after this move, 0..100, for the swing chart. */
  p0WinPct: number;
  /**
   * Change in the mover's own estimate since their previous move, in points.
   * Compared with the same bot's earlier estimate, so two bots of different
   * strength do not make the number jump back and forth.
   */
  swing: number;
  /**
   * How the opponent's bot re-rated its own chances after seeing this move.
   * Filled in once the next move is searched (see attachReactions).
   */
  reaction: { player: PlayerId; winPct: number; swing: number } | null;
  /** The move shifted the opponent's estimate by KEY_MOMENT_POINTS or more. */
  keyMoment: boolean;
  /** Mover's own pieces the opponent can capture right after this move. */
  piecesAtRisk: string[];
  /** Opponent pieces the mover threatens to capture next turn. */
  threats: string[];
  materialAfter: { dark: { men: number; kings: number }; light: { men: number; kings: number } };
  /** What the move changed, read off the positions before and after it (see insightFacts). */
  insight?: CheckersInsight;
}

export interface CheckersInsight {
  /** Mover's pieces the opponent could capture before this move and no longer can. */
  saved: string[];
  /** Mover's pieces the opponent can capture now, each with the squares of the pieces that can take it. */
  openTo: Array<{ square: string; kind: "man" | "king"; by: string[]; wasOpen: boolean }>;
  /** Opponent pieces the mover now threatens that it did not threaten before. */
  newThreats: Array<{ square: string; kind: "man" | "king" }>;
  /** Captures are compulsory and the opponent has one, so their next move must be a capture. */
  foeMustCapture: boolean;
  /** Pieces on the board before the move: [Dark, Light]. */
  piecesBefore: [number, number];
}

/** Squares the side to move in `s` can capture, with the squares of the pieces that can take each. */
function capturable(s: CheckersState): Map<string, string[]> {
  const n = s.options.boardSize;
  const out = new Map<string, string[]>();
  for (const m of legalMovesInfo(s).moves)
    for (const c of m.captures) {
      const by = out.get(squareName(c, n)) ?? [];
      const from = squareName(m.from, n);
      if (!by.includes(from)) by.push(from);
      out.set(squareName(c, n), by);
    }
  return out;
}

/** Engine facts on what a move changes: threats it ends, opens or creates. */
export function insightFacts(before: CheckersState, move: CheckersMove): { insight: CheckersInsight } {
  const n = before.options.boardSize;
  const me = before.toMove;
  const foe = (1 - me) as PlayerId;
  const after = applyMove(before, move);
  const foeBefore = capturable({ ...before, toMove: foe });
  const foeAfter = capturable({ ...after, toMove: foe });
  const mineBefore = capturable({ ...before, toMove: me });
  const mineAfter = capturable({ ...after, toMove: me });
  const from = squareName(move.from, n);
  const to = squareName(move.path[move.path.length - 1], n);
  // The moved piece counts as saved only if it is safe on its new square.
  const saved = [...foeBefore.keys()].filter((sq) => !foeAfter.has(sq) && !(sq === from && foeAfter.has(to))).sort();
  const kind = (sq: string) => (isKing(after.board[parseName(sq, n)]) ? "king" : "man") as "man" | "king";
  const openTo = [...foeAfter.entries()]
    .map(([square, by]) => ({ square, kind: kind(square), by: by.sort(), wasOpen: foeBefore.has(square) }))
    .sort((a, b) => a.square.localeCompare(b.square));
  const newThreats = [...mineAfter.keys()]
    .filter((sq) => !mineBefore.has(sq))
    .sort()
    .map((square) => ({ square, kind: kind(square) }));
  const pieces = (s: CheckersState, p: PlayerId) => {
    const c = countPieces(s, p);
    return c.men + c.kings;
  };
  return {
    insight: {
      saved,
      openTo,
      newThreats,
      foeMustCapture: before.options.mandatoryCapture && foeAfter.size > 0,
      piecesBefore: [pieces(before, 0), pieces(before, 1)],
    },
  };
}

const WHY_RULES: WhyRules<CheckersState, CheckersMove> = {
  turn: (s) => s.toMove,
  moves: (s) => legalMovesInfo(s).moves,
  apply: applyMove,
  result: (s) => checkersEngine.result(s),
  notation: (s, m) => moveNotation(m, s.options.boardSize),
  names: PLAYER_NAMES,
};

/** Facts to compare moves by: pieces taken, a crowning, pieces left open and new threats. */
function moveFacts(before: CheckersState, move: CheckersMove): Fact[] {
  const n = moveNotation(move, before.options.boardSize);
  const ins = insightFacts(before, move).insight;
  const facts: Fact[] = [];
  for (let k = 1; k <= move.captures.length; k++) facts.push({ key: `took${k}`, rank: 80, miss: k === 1 ? `It does not capture; ${n} does.` : `It takes fewer pieces than ${n}.` });
  if (move.promotes) facts.push({ key: "crowns", rank: 75, miss: `It does not crown a king as ${n} does.` });
  for (const t of ins.openTo) facts.push({ key: `open:${t.square}:${t.kind}`, rank: t.kind === "king" ? 72 : 70, bad: `It would leave the ${t.kind} on ${t.square} open to capture from ${list(t.by)}.` });
  for (const t of ins.newThreats) facts.push({ key: `threat:${t.square}`, rank: 40, miss: `It does not threaten the ${t.kind} on ${t.square} as ${n} does.` });
  return facts;
}

/** Why the bot passed over `alt`: the first engine fact that tells it apart from the move played. */
export function whyNot(before: CheckersState, played: CheckersMove, alt: string): string | null {
  return whyNotWith(WHY_RULES, before, played, alt, moveFacts);
}

function parseName(name: string, n: number): number {
  for (let sq = 0; sq < n * n; sq++) if (squareName(sq, n) === name) return sq;
  return -1;
}

export interface MoveText {
  /** Layer 1, always shown: one sentence on what happened. */
  what: string;
  /** Layer 1b, under the headline: what the move changes. */
  insight?: string | null;
  /** Layer 2, on tap: why the move is allowed (rule ids give the full text). */
  why: string;
  /** Layer 3, key moments only: why it is a good (or bad) choice. */
  smart: string | null;
}

/** Swing in Dark's win chance that marks a key moment (guess, to tune). */
export const KEY_MOMENT_POINTS = 15;

export function buildFactPacket(
  before: CheckersState,
  move: CheckersMove,
  search: SearchResult<CheckersMove>,
  /** The mover's own win estimate after their previous move (50 at the start). */
  prevMoverWinPct: number,
): FactPacket {
  const n = before.options.boardSize;
  const info = legalMovesInfo(before);
  const after = applyMove(before, move);
  const player = before.toMove;
  const piece = before.board[move.from];
  const chosen = search.candidates.find((c) => sameMove(c.move, move));
  // A forced move is not searched, so it keeps the mover's previous estimate.
  const winPct =
    info.moves.length === 1 || !chosen ? prevMoverWinPct : Math.round(chosen.winRate * 100);
  const p0WinPct = player === 0 ? winPct : 100 - winPct;
  const swing = winPct - prevMoverWinPct;

  // Threat detectors: what can each side capture right after the move?
  const opponentReplies = legalMovesInfo(after);
  const atRisk = new Set<string>();
  for (const m of opponentReplies.moves) for (const c of m.captures) atRisk.add(squareName(c, n));
  const threats = new Set<string>();
  const ourNext = legalMovesInfo({ ...after, toMove: player });
  for (const m of ourNext.moves) for (const c of m.captures) threats.add(squareName(c, n));

  return {
    ply: before.ply,
    player,
    notation: moveNotation(move, n),
    pieceKind: isKing(piece) ? "king" : "man",
    from: squareName(move.from, n),
    to: squareName(move.path[move.path.length - 1], n),
    via: move.path.slice(0, -1).map((s) => squareName(s, n)),
    captured: move.captures.map((c) => ({
      square: squareName(c, n),
      kind: isKing(before.board[c]) ? "king" : "man",
    })),
    promotes: move.promotes,
    ruleIds: moveRuleIds(before, move, info),
    legalMoveCount: info.moves.length,
    forcedCapture: info.forcedCapture && move.captures.length > 0,
    longestApplied: info.longestApplied,
    candidates: search.candidates.slice(0, 3).map((c) => ({
      notation: moveNotation(c.move, n),
      winRate: Math.round(c.winRate * 100),
      visits: c.visits,
    })),
    winPct,
    p0WinPct,
    swing,
    reaction: null,
    keyMoment: false,
    piecesAtRisk: [...atRisk].sort(),
    threats: [...threats].sort(),
    materialAfter: { dark: countPieces(after, 0), light: countPieces(after, 1) },
    ...insightFacts(before, move),
  };
}

/**
 * Marks key moments. A move is a key moment when the opponent, searching the
 * position it created, rates its own chances very differently than it did
 * before. Comparing each bot only with itself keeps two bots of different
 * strength from looking like swings.
 */
export function attachReactions(packets: FactPacket[]): void {
  for (let i = 0; i + 1 < packets.length; i++) {
    const next = packets[i + 1];
    if (next.legalMoveCount === 1) continue; // forced replies are not searched
    packets[i].reaction = { player: next.player, winPct: next.winPct, swing: next.swing };
    packets[i].keyMoment = Math.abs(next.swing) >= KEY_MOMENT_POINTS;
  }
}

function sameMove(a: CheckersMove, b: CheckersMove): boolean {
  return a.from === b.from && a.path.join() === b.path.join();
}

const COUNT_WORDS = ["", "", "double", "triple", "quadruple", "five-piece", "six-piece", "seven-piece", "eight-piece", "nine-piece"];

function list(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return items.slice(0, -1).join(", ") + " and " + items[items.length - 1];
}

/** Version 1 explanations: sentence templates filled only from the packet. */
export function explainMove(p: FactPacket): MoveText {
  const who = PLAYER_NAMES[p.player];
  const foe = PLAYER_NAMES[1 - p.player];
  let what: string;
  if (p.captured.length === 0) {
    what = `${who} moves a ${p.pieceKind} from ${p.from} to ${p.to}.`;
  } else if (p.captured.length === 1) {
    const c = p.captured[0];
    what = `${who}'s ${p.pieceKind} jumps from ${p.from} to ${p.to}, capturing ${foe}'s ${c.kind} on ${c.square}.`;
  } else {
    const kind = COUNT_WORDS[p.captured.length] ?? `${p.captured.length}-piece`;
    what = `${who}'s ${p.pieceKind} makes a ${kind} jump from ${p.from} to ${p.to} via ${list(p.via)}, capturing pieces on ${list(p.captured.map((c) => c.square))}.`;
  }
  if (p.promotes) what += ` It reaches the far row and is crowned king.`;

  const whyParts: string[] = [];
  if (p.captured.length === 0) {
    whyParts.push(
      p.pieceKind === "man"
        ? "A man may step one square diagonally forward onto an empty square."
        : "A king may move diagonally forward or backward onto empty squares.",
    );
  } else {
    whyParts.push(`The ${foe} piece${p.captured.length > 1 ? "s were" : " was"} diagonally in reach with an empty square beyond, so the jump is legal.`);
    if (p.captured.length > 1) whyParts.push("After each jump the same piece could jump again, so it continued in the same turn.");
  }
  if (p.forcedCapture) whyParts.push(`Captures are mandatory in this ruleset, and a jump was available, so ${who} had to capture.`);
  if (p.longestApplied) whyParts.push("Shorter captures were not allowed, because the rules require taking the most pieces possible.");
  if (p.legalMoveCount === 1) whyParts.push(`This was ${who}'s only legal move.`);
  if (p.promotes) whyParts.push("Any man that ends its move on the far row becomes a king.");

  let smart: string | null = null;
  const slipAlt = p.legalMoveCount > 1 ? p.candidates.find((c) => c.notation !== p.notation) : undefined;
  const slip = !!slipAlt && slipAlt.winRate >= p.winPct + 2;
  if (slip || p.keyMoment || (p.legalMoveCount > 1 && p.captured.length > 0 && p.candidates.length > 1)) {
    const parts: string[] = [];
    const alt = p.legalMoveCount > 1 ? p.candidates.find((c) => c.notation !== p.notation) : undefined;
    if (p.keyMoment && p.reaction) {
      const other = PLAYER_NAMES[p.reaction.player];
      const dir = p.reaction.swing < 0 ? "down" : "up";
      parts.push(
        `Key moment: after this move, ${other}'s bot rates its chance to win at ${p.reaction.winPct}%, ${dir} ${Math.abs(p.reaction.swing)} points from before.`,
      );
      const standing = standingLine(p, PLAYER_NAMES);
      if (standing) parts.push(standing);
    }
    if (alt && slip) {
      parts.push(`A slip: the bot's own search preferred ${alt.notation} (${alt.winRate}% to win, against ${p.winPct}% for this move). The weaker bots make mistakes on purpose, the way people do.`);
    } else if (alt) {
      parts.push(`The bot rated this move at ${p.winPct}% to win, against ${alt.winRate}% for its next choice, ${alt.notation}.`);
    }
    smart = parts.length > 0 ? parts.join(" ") : null;
  }

  return { what, insight: insightLine(p), why: whyParts.join(" "), smart };
}

const KINDS = { man: ["man", "men"], king: ["king", "kings"] } as const;

/** "the man on d4", "the men on d4 and f4", "the pieces on d4 and f4" */
function pieces(items: Array<{ square: string; kind: "man" | "king" }>): string {
  const kinds = new Set(items.map((i) => i.kind));
  const noun = kinds.size > 1 ? "pieces" : KINDS[items[0].kind][items.length > 1 ? 1 : 0];
  return `the ${noun} on ${list(items.map((i) => i.square))}`;
}

/** Layer 1b: what the move changes, from the insight facts. At most two sentences. */
function insightLine(p: FactPacket): string | null {
  const ins = p.insight;
  if (!ins) return null;
  const who = PLAYER_NAMES[p.player];
  const foe = PLAYER_NAMES[1 - p.player];
  const parts: string[] = [];
  if (p.captured.length > 0) {
    const m = p.materialAfter;
    const mine = p.player === 0 ? m.dark : m.light;
    const theirs = p.player === 0 ? m.light : m.dark;
    const a = mine.men + mine.kings;
    const b = theirs.men + theirs.kings;
    const was = ins.piecesBefore[p.player] - ins.piecesBefore[1 - p.player];
    if (a === b) parts.push(`That levels the pieces at ${a} each.`);
    else if (a > b) parts.push(`${who} ${was > 0 ? "is now further ahead" : "goes ahead"}, ${a} pieces to ${b}.`);
    else parts.push(`${foe} is still ahead, ${b} pieces to ${a}.`);
  }
  const moved = p.to;
  if (ins.openTo.length > 0) {
    const by = [...new Set(ins.openTo.flatMap((o) => o.by))].sort();
    const still = ins.openTo.every((o) => o.wasOpen);
    const self = ins.openTo.length === 1 && ins.openTo[0].square === moved;
    const head = still
      ? `${pieces(ins.openTo).replace(/^the/, "The")} ${ins.openTo.length > 1 ? "are" : "is"} still open to a jump`
      : self
        ? `It leaves the ${ins.openTo[0].kind} open to a jump`
        : `It leaves ${pieces(ins.openTo)} open to a jump`;
    parts.push(`${head} from ${list(by)}${ins.foeMustCapture ? `, and captures are compulsory, so ${foe} must take.` : "."}`);
  } else if (ins.saved.length > 0) {
    parts.push(ins.saved.length === 1 && ins.saved[0] === p.from ? `It moves the ${p.pieceKind} out of danger.` : `It ends ${foe}'s threat to ${list(ins.saved)}.`);
  }
  if (ins.newThreats.length > 0) {
    parts.push(`${who} now threatens to jump ${pieces(ins.newThreats)}.`);
  }
  return insightText(parts);
}

/**
 * Guardrail: every square and percentage in the text must come from the
 * packet. Template text always passes; this check exists for model-written
 * text in version 2.
 */
export function checkTextAgainstPacket(text: string, p: FactPacket): string[] {
  const allowedSquares = new Set<string>([
    p.from,
    p.to,
    ...p.via,
    ...p.captured.map((c) => c.square),
    ...p.piecesAtRisk,
    ...p.threats,
    ...p.candidates.flatMap((c) => c.notation.split(/[-x]/)),
    ...(p.insight ? [...p.insight.saved, ...p.insight.newThreats.map((t) => t.square), ...p.insight.openTo.flatMap((o) => [o.square, ...o.by])] : []),
  ]);
  const allowedNumbers = new Set<string>([
    String(p.winPct),
    String(Math.abs(p.swing)),
    ...(p.reaction ? [String(p.reaction.winPct), String(Math.abs(p.reaction.swing))] : []),
    ...p.candidates.map((c) => String(c.winRate)),
  ]);
  const problems: string[] = [];
  for (const sq of text.match(/\b[a-j](?:10|[1-9])\b/g) ?? []) {
    if (!allowedSquares.has(sq)) problems.push(`square ${sq} is not in the facts`);
  }
  const m = p.materialAfter;
  allowedNumbers.add(String(m.dark.men + m.dark.kings)).add(String(m.light.men + m.light.kings)).add(String(p.captured.length));
  for (const pct of text.match(/\b\d+(?=%| points| pieces| each)|(?<=pieces to )\d+/g) ?? []) {
    if (!allowedNumbers.has(pct)) problems.push(`number ${pct} is not in the facts`);
  }
  return problems;
}

export interface StrategyTag {
  id: "only" | "multi" | "capture" | "king" | "threat" | "risk" | "quiet";
  label: string;
  detail: string;
}

/**
 * Plain strategy labels for a move, each one read straight off the packet,
 * so they can never claim more than the engine and search found.
 */
export function strategyTags(p: FactPacket): StrategyTag[] {
  const foe = PLAYER_NAMES[1 - p.player];
  const tags: StrategyTag[] = [];
  if (p.legalMoveCount === 1) tags.push({ id: "only", label: "Only move", detail: "Every other move was against the rules, so there was nothing to choose." });
  if (p.captured.length > 1) {
    tags.push({ id: "multi", label: "Multi-jump", detail: `Takes ${p.captured.length} pieces in one turn.` });
  } else if (p.captured.length === 1) {
    tags.push({ id: "capture", label: "Win material", detail: `Removes ${foe}'s piece on ${p.captured[0].square}.` });
  }
  if (p.promotes) tags.push({ id: "king", label: "Crown a king", detail: "A king can move backward too, which makes it far stronger than a man." });
  if (p.threats.length > 0) tags.push({ id: "threat", label: "Make a threat", detail: `Now attacks ${list(p.threats)}.` });
  if (p.piecesAtRisk.length > 0 && p.captured.length === 0 && p.legalMoveCount > 1 && p.winPct >= 60 && p.swing >= 0) {
    // Gives a man away while the bot's own estimate holds up: the forced reply should pay it back.
    tags.push({
      id: "threat",
      label: "Set up a shot",
      detail: `Leaves ${list(p.piecesAtRisk)} open to capture, yet the bot still rates its chances at ${p.winPct}%. The forced jump should open something up.`,
    });
  } else if (p.piecesAtRisk.length > 0) {
    tags.push({
      id: "risk",
      label: p.captured.length > 0 ? "Trade" : "Offer a trade",
      detail: `Leaves ${list(p.piecesAtRisk)} open to capture.${p.legalMoveCount > 1 ? " The bot still chose it over the alternatives." : ""}`,
    });
  }
  if (tags.length === 0) tags.push({ id: "quiet", label: "Build up", detail: "No capture, and no piece left where it can be jumped next turn." });
  return tags;
}

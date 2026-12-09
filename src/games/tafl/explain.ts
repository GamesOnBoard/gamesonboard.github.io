import type { PlayerId } from "../../core/game";
import { measure, numWord, whyNotWith, type Fact, type WhyRules } from "../../core/why-not";
import type { SearchResult } from "../../bots/mcts";
import { insightText, possessive, count } from "../../core/insight";
import { basePacketNumbers, checkNumbers, list, smartLines, type BasePacket, type MoveText, type StrategyTag } from "../../core/packet";
import {
  applyMove,
  cellName,
  corners,
  isEscape,
  KING,
  kingAt,
  kingPressure,
  kingRoutes,
  legalMoves,
  moveNotation,
  moveRuleIds,
  PLAYER_NAMES,
  type TaflMove,
  type TaflState, taflEngine, ATT
} from "./engine";

export interface TaflPacket extends BasePacket {
  from: string;
  to: string;
  king: boolean;
  /** Pieces captured by this move. */
  captured: string[];
  kingTaken: boolean;
  escaped: boolean;
  /** Escape squares the king can reach next move, after this move. */
  routes: string[];
  /** Escape squares the king could reach before this move that are now shut. */
  shut: string[];
  /** Attackers next to the king after the move. */
  pressure: number;
  /** Squares the moved piece could be captured from next move (empty if safe). */
  exposedTo: string[];
  /** Enemy pieces the mover now threatens to capture next move. */
  threatens: string[];
  /** The moved attacker now sits next to a corner, guarding it (corner-escape games). */
  guardsCorner: boolean;
  piecesLeft: number[];
  /** What the move changed (see insightFacts). */
  insight?: TaflInsight;
}

export interface TaflInsight {
  /** Mover's pieces the other side could capture before this move and no longer can (the moved piece counts if it is safe now). */
  saved: string[];
  /** Mover's pieces (other than the moved one) the other side can capture now and could not before. */
  opened: string[];
}

const WHY_RULES: WhyRules<TaflState, TaflMove> = {
  turn: (s) => s.toMove,
  moves: legalMoves,
  apply: applyMove,
  result: (s) => taflEngine.result(s),
  notation: moveNotation,
  names: PLAYER_NAMES,
};

/** Facts to compare moves by: pieces captured, and own pieces left open to capture. */
function moveFacts(before: TaflState, move: TaflMove): Fact[] {
  const me = before.toMove;
  const after = applyMove(before, move);
  const pieces = (s: TaflState, side: PlayerId) => s.cells.filter((x) => x !== 0 && (x === ATT ? 0 : 1) === side).length;
  const took = pieces(before, (1 - me) as PlayerId) - pieces(after, (1 - me) as PlayerId);
  const facts: Fact[] = [measure("captures", 80, took, "high", (a, p, pn) => (a === 0 ? `It captures nothing; ${pn} captures ${count(p, "piece", "pieces")}.` : `It captures ${count(a, "piece", "pieces")}, against ${numWord(p)} for ${pn}.`))];
  if (!taflEngine.result(after)) {
    for (const c of captureMap(after).keys()) {
      // The king is not taken like other pieces; a reply that takes it is a win, said above.
      if (after.cells[c] === 0 || after.cells[c] === KING || (after.cells[c] === ATT ? 0 : 1) !== me) continue;
      facts.push({ key: `open:${c}`, rank: 70, bad: `It would leave the piece on ${cellName(after.n, c)} open to capture.` });
    }
  }
  return facts;
}

/** Why the bot passed over `alt`: the first engine fact that tells it apart from the move played. */
export function whyNot(before: Parameters<typeof WHY_RULES.apply>[0], played: Parameters<typeof WHY_RULES.apply>[1], alt: string): string | null {
  return whyNotWith(WHY_RULES, before, played, alt, moveFacts);
}

/** Engine facts: own pieces this move takes out of danger, or newly leaves open. */
export function insightFacts(before: TaflState, move: TaflMove): { insight: TaflInsight } {
  const p = before.toMove;
  const foe = (1 - p) as PlayerId;
  const after = applyMove(before, move);
  const name = (c: number) => cellName(before.n, c);
  const over = kingAt(after) < 0 || (before.cells[move.from] === KING && isEscape(before.options, before.n, move.to));
  const was = captureMap({ ...before, toMove: foe });
  const now = over ? new Map<number, number[]>() : captureMap(after);
  const saved = [...was.keys()].filter((c) => c !== move.from && after.cells[c] === before.cells[c] && !now.has(c)).map(name);
  if (was.has(move.from) && !now.has(move.to)) saved.unshift(name(move.from));
  const opened = [...now.keys()].filter((c) => c !== move.to && after.cells[c] === before.cells[c] && !was.has(c)).map(name);
  return { insight: { saved, opened } };
}

/** Layer 1b: pieces saved or left open, and the count after a capture. */
function insightLine(p: TaflPacket): string | null {
  const ins = p.insight;
  if (!ins || p.kingTaken || p.escaped) return null;
  const foe = PLAYER_NAMES[1 - p.player];
  const parts: string[] = [];
  if (p.captured.length) parts.push(`Pieces left: ${p.piecesLeft[0]} attackers, and ${p.piecesLeft[1]} defenders besides the king.`);
  if (ins.opened.length) parts.push(`It leaves ${ins.opened.length === 1 ? `the piece on ${ins.opened[0]}` : `the pieces on ${list(ins.opened)}`} open to capture.`);
  else if (ins.saved.length) parts.push(ins.saved.length === 1 && ins.saved[0] === p.from ? "It moves the piece out of danger." : `It ends the ${possessive(foe.toLowerCase())} threat to ${ins.saved.length === 1 ? `the piece on ${ins.saved[0]}` : `the pieces on ${list(ins.saved)}`}.`);
  return insightText(parts);
}

/** Squares from which `side` could capture the piece on `target` next move, and pieces `side` could capture. */
function captureMap(s: TaflState): Map<number, number[]> {
  const out = new Map<number, number[]>();
  for (const m of legalMoves(s)) {
    const a = applyMove(s, m);
    for (let c = 0; c < s.cells.length; c++) {
      if (s.cells[c] !== 0 && a.cells[c] === 0 && c !== m.from) {
        if (!out.has(c)) out.set(c, []);
        out.get(c)!.push(m.to);
      }
    }
  }
  return out;
}

export function buildFactPacket(before: TaflState, move: TaflMove, search: SearchResult<TaflMove>, prevMoverWinPct: number): TaflPacket {
  const p = before.toMove;
  const n = before.n;
  const after = applyMove(before, move);
  const legal = legalMoves(before);
  const chosen = search.candidates.find((c) => c.move.from === move.from && c.move.to === move.to);
  const winPct = legal.length === 1 || !chosen ? prevMoverWinPct : Math.round(chosen.winRate * 100);
  const name = (c: number) => cellName(n, c);
  const captured: number[] = [];
  for (let c = 0; c < before.cells.length; c++) if (before.cells[c] !== 0 && after.cells[c] === 0 && c !== move.from) captured.push(c);
  const kingTaken = kingAt(after) < 0;
  const escaped = before.cells[move.from] === KING && isEscape(before.options, n, move.to);
  const routesBefore = kingRoutes({ ...before, toMove: 1 });
  const routesAfter = kingTaken || escaped ? [] : kingRoutes(after);
  const over = kingTaken || escaped;
  const foeMap = over ? new Map<number, number[]>() : captureMap(after);
  const myMap = over ? new Map<number, number[]>() : captureMap({ ...after, toMove: p as PlayerId });
  const exposedTo = foeMap.get(move.to) ?? [];
  const threatens = [...myMap.keys()].filter((c) => after.cells[c] !== 0 && (after.cells[c] === KING ? p === 0 : true) && (p === 0 ? after.cells[c] !== 1 : after.cells[c] === 1));
  const guardsCorner =
    p === 0 &&
    !before.options.edgeEscape &&
    corners(n).some((c) => {
      const r = Math.floor(c / n);
      const k = c % n;
      const tr = Math.floor(move.to / n);
      const tk = move.to % n;
      return Math.abs(r - tr) + Math.abs(k - tk) === 2 && Math.abs(r - tr) === 1;
    });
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
    from: name(move.from),
    to: name(move.to),
    king: before.cells[move.from] === KING,
    captured: captured.map(name),
    kingTaken,
    escaped,
    routes: routesAfter.map(name),
    shut: p === 0 ? routesBefore.filter((c) => !routesAfter.includes(c)).map(name) : [],
    pressure: kingTaken ? 4 : kingPressure(after),
    exposedTo: [...new Set(exposedTo)].map(name),
    threatens: threatens.map(name),
    guardsCorner,
    piecesLeft: [after.cells.filter((v) => v === 1).length, after.cells.filter((v) => v === 2).length],
    ...insightFacts(before, move)
  };
}

const pieceWord = (p: TaflPacket) => (p.king ? "the king" : p.player === 0 ? "an attacker" : "a defender");

export function explainMove(p: TaflPacket): MoveText {
  const who = PLAYER_NAMES[p.player];
  let what = `The ${who.toLowerCase()} move ${pieceWord(p)} from ${p.from} to ${p.to}.`;
  if (p.kingTaken) what += " The king is surrounded and captured.";
  else if (p.captured.length) what += ` ${p.captured.length === 1 ? "The piece" : "The pieces"} on ${list(p.captured)} ${p.captured.length === 1 ? "is" : "are"} sandwiched and taken.`;
  if (p.escaped) what += " The king has escaped.";
  const why: string[] = ["Every piece moves like a rook in chess: any distance in a straight line, never jumping. Only the king may stop on the centre or the escape corners."];
  if (p.captured.length && !p.kingTaken) why.push("A piece is captured when the enemy traps it between two of their pieces in a line, or between one piece and a hostile square.");
  if (p.kingTaken) why.push("The king is captured by surrounding him: on four sides when he is on or beside the centre square, otherwise on two opposite sides, unless the strong-king rule is on.");
  if (p.escaped) why.push("The defenders win as soon as the king reaches an escape square.");
  if (p.legalMoveCount === 1) why.push(`This was the ${who.toLowerCase()}' only legal move.`);
  const smart = smartLines(p, PLAYER_NAMES);
  return { what, insight: insightLine(p), why: why.join(" "), smart: smart.length ? smart.join(" ") : null };
}

export function checkTextAgainstPacket(text: string, p: TaflPacket): string[] {
  const problems = checkNumbers(text, basePacketNumbers(p));
  const allowed = new Set<string>([p.from, p.to, ...p.captured, ...p.routes, ...p.shut, ...p.exposedTo, ...p.threatens, ...(p.insight ? [...p.insight.saved, ...p.insight.opened] : []), ...p.candidates.flatMap((c) => c.notation.split("-"))]);
  for (const sq of text.match(/\b[a-i][1-9]\b/g) ?? []) if (!allowed.has(sq)) problems.push(`square ${sq} is not in the facts`);
  return problems;
}

export function strategyTags(p: TaflPacket): StrategyTag[] {
  const tags: StrategyTag[] = [];
  if (p.escaped) return [{ id: "capture", label: "Escape", detail: "The king reaches an escape square. The defenders win." }];
  if (p.kingTaken) return [{ id: "capture", label: "King captured", detail: "The attackers close the last side. The attackers win." }];
  if (p.legalMoveCount === 1) tags.push({ id: "only", label: "Only move", detail: "Every other move was against the rules." });
  if (p.captured.length) tags.push({ id: "capture", label: "Capture", detail: `Takes the piece${p.captured.length > 1 ? "s" : ""} on ${list(p.captured)}.` });
  if (p.player === 1 && p.routes.length >= 2) tags.push({ id: "multi", label: "Double escape", detail: `The king can reach ${list(p.routes)}. The attackers can only block one.` });
  else if (p.player === 1 && p.routes.length === 1) tags.push({ id: "threat", label: "Escape threat", detail: `The king threatens to reach ${p.routes[0]} next move.` });
  if (p.shut.length) tags.push({ id: "safe", label: "Block", detail: `Shuts the king's path to ${list(p.shut)}.` });
  if (p.guardsCorner && !p.shut.length) tags.push({ id: "safe", label: "Guard the corner", detail: "An attacker beside a corner blocks it, so the king cannot slip in." });
  if (p.player === 0 && p.pressure >= 2 && !p.captured.length) tags.push({ id: "threat", label: "Close in", detail: `${p.pressure} attackers now stand next to the king.` });
  if (p.threatens.length && !tags.some((t) => t.id === "threat" || t.id === "multi")) tags.push({ id: "threat", label: "Attack", detail: `Threatens to capture on ${list(p.threatens.slice(0, 3))} next move.` });
  if (p.player === 0 && p.routes.length) tags.push({ id: "risk", label: "Route open", detail: `The king can still reach ${list(p.routes)}.` });
  if (p.exposedTo.length) tags.push({ id: "risk", label: "Exposed", detail: `The moved piece can be captured next move.` });
  if (tags.length === 0 || (tags.length === 1 && tags[0].id === "only")) {
    tags.push(p.player === 0 ? { id: "quiet", label: "Tighten the ring", detail: "Attackers win by forming a wall the king cannot cross, then closing in." } : { id: "quiet", label: "Make room", detail: "Defenders open lines for the king and keep the attackers stretched." });
  }
  return tags;
}

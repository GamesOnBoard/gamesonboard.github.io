import type { PlayerId } from "../../core/game";
import { measure, numWord, whyNotWith, type Fact, type WhyRules } from "../../core/why-not";
import type { SearchResult } from "../../bots/mcts";
import { insightText, count, possessive } from "../../core/insight";
import { basePacketNumbers, checkNumbers, list, smartLines, type BasePacket, type MoveText, type StrategyTag } from "../../core/packet";
import {
  applyMove,
  group,
  legalMoves,
  mark,
  moveNotation,
  moveRuleIds,
  neighbours,
  play,
  PLAYER_NAMES,
  pointName,
  scores,
  type GoMove,
  type GoState, goEngine
} from "./engine";

export interface GoPacket extends BasePacket {
  pass: boolean;
  /** The pass ended the game. */
  ends: boolean;
  point: string | null;
  captured: string[];
  ko: boolean;
  /** Opposing stones now in atari (one liberty left), by group. */
  atari: string[][];
  /** Own stones that were in atari and now have room again. */
  saved: string[];
  /** The played stone's group has a single liberty. */
  selfAtari: boolean;
  /** Mover's and opponent's current count (area or territory, komi included). */
  count: { mine: number; theirs: number };
  /** What the move changed (see insightFacts). */
  insight?: GoInsight;
  /** KataGo's estimate of the final score margin for the mover after this move, komi included (rounded to 0.5). */
  lead?: number;
  /** KataGo's own first choice, when the bot played a different (near-equal) move. */
  top?: string | null;
  /** KataGo's score estimate for the mover after its next-best move (the first other candidate). */
  altLead?: number;
  /** Distance of the stone from the nearest edge: 1 = first line. */
  line?: number;
}

export interface GoInsight {
  /** Mover's groups (other than the one just played) still in atari after the move, by their first stone. */
  stillAtari: string[];
  /** Liberties of the group the new stone joined. */
  libs: number;
  /** Opponent groups next to the stone that went down to two liberties. */
  squeezed: string[];
}

const WHY_RULES: WhyRules<GoState, GoMove> = {
  turn: (s) => s.toMove,
  moves: legalMoves,
  apply: applyMove,
  result: (s) => goEngine.result(s),
  notation: moveNotation,
  names: PLAYER_NAMES,
  winsText: (n) => (n === "pass" ? "It does not end the game; passing now ends it with a win on the count." : `It does not win at once; ${n} does.`),
  givesWinText: (foe, reply) => (reply === "pass" ? `It would let ${foe} pass to end the game and win on the count.` : `It would let ${foe} win at once with ${reply}.`),
};

/** Facts to compare moves by: stones captured, and own groups left in atari. */
function moveFacts(before: GoState, move: GoMove): Fact[] {
  if (move.pt < 0) return [];
  const me = before.toMove;
  const foe = (1 - me) as PlayerId;
  const after = applyMove(before, move);
  const stonesOf = (s: GoState, m: number) => s.board.filter((x) => x === m).length;
  const took = stonesOf(before, mark(foe)) - stonesOf(after, mark(foe));
  const facts: Fact[] = [measure("captures", 80, took, "high", (a, p, pn) => (a === 0 ? `It captures nothing; ${pn} captures ${count(p, "stone", "stones")}.` : `It captures ${count(a, "stone", "stones")}, against ${numWord(p)} for ${pn}.`))];
  const seen = new Set<number>();
  for (let pt = 0; pt < after.board.length; pt++) {
    if (after.board[pt] !== mark(me) || seen.has(pt)) continue;
    const g = group(after.board, after.n, pt);
    g.stones.forEach((x) => seen.add(x));
    if (g.libs.length !== 1) continue;
    const at = pointName(after.n, Math.min(...g.stones));
    facts.push({ key: `atari:${at}`, rank: g.stones.includes(move.pt) ? 72 : 70, bad: `It would leave the ${PLAYER_NAMES[me]} group at ${at} in atari, one liberty from capture.` });
  }
  return facts;
}

/** Why the bot passed over `alt`: the first engine fact that tells it apart from the move played. */
export function whyNot(before: Parameters<typeof WHY_RULES.apply>[0], played: Parameters<typeof WHY_RULES.apply>[1], alt: string): string | null {
  return whyNotWith(WHY_RULES, before, played, alt, moveFacts);
}

/** Engine facts: groups left in atari, the new group's liberties, and opponent groups squeezed to two. */
export function insightFacts(before: GoState, move: GoMove): { insight?: GoInsight } {
  if (move.pt < 0) return {};
  const n = before.n;
  const p = before.toMove;
  const me = mark(p);
  const them = mark((1 - p) as PlayerId);
  const after = applyMove(before, move);
  const nm = (x: number) => pointName(n, x);
  const own = group(after.board, n, move.pt);
  const seen = new Set<number>(own.stones);
  const stillAtari: string[] = [];
  for (let x = 0; x < n * n; x++) {
    if (after.board[x] !== me || seen.has(x)) continue;
    const g = group(after.board, n, x);
    g.stones.forEach((y) => seen.add(y));
    if (g.libs.length === 1) stillAtari.push(nm(Math.min(...g.stones)));
  }
  const squeezed: string[] = [];
  const done = new Set<number>();
  for (const y of neighbours(n)[move.pt]) {
    if (after.board[y] !== them || done.has(y)) continue;
    const g = group(after.board, n, y);
    g.stones.forEach((z) => done.add(z));
    if (g.libs.length === 2 && group(before.board, n, y).libs.length > 2) squeezed.push(nm(Math.min(...g.stones)));
  }
  return { insight: { stillAtari: stillAtari.sort(), libs: own.libs.length, squeezed: squeezed.sort() } };
}

/** Search result, optionally with KataGo's score estimates (see simulate.ts GoSearch). */
type Searched = SearchResult<GoMove> & { lead?: number; leads?: Record<string, number>; best?: GoMove };

const half = (x: number) => Math.round(x * 2) / 2 || 0;

export function buildFactPacket(before: GoState, move: GoMove, search: Searched, prevMoverWinPct: number): GoPacket {
  const n = before.n;
  const p = before.toMove;
  const foe = (1 - p) as PlayerId;
  const after = applyMove(before, move);
  const legal = legalMoves(before);
  const chosen = search.candidates.find((c) => c.move.pt === move.pt);
  const winPct = !chosen ? prevMoverWinPct : Math.round(chosen.winRate * 100);
  const nm = (x: number) => pointName(n, x);
  const sc = scores(after);
  const base = {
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
    count: { mine: sc[p], theirs: sc[foe] },
    ...(search.lead !== undefined ? engineFacts(before, move, search) : {}),
  };
  if (move.pt < 0) return { ...base, pass: true, ends: before.passes >= 1, point: null, captured: [], ko: false, atari: [], saved: [], selfAtari: false };
  const info = play(before, move.pt)!;
  const them = mark(foe);
  const me = mark(p);
  const atari: string[][] = [];
  const seen = new Set<number>();
  for (const y of neighbours(n)[move.pt]) {
    if (after.board[y] !== them || seen.has(y)) continue;
    const g = group(after.board, n, y);
    g.stones.forEach((x) => seen.add(x));
    if (g.libs.length === 1) atari.push(g.stones.map(nm).sort());
  }
  const saved: string[] = [];
  for (const y of neighbours(n)[move.pt]) {
    if (before.board[y] !== me) continue;
    if (group(before.board, n, y).libs.length === 1 && info.libs > 1) saved.push(...group(before.board, n, y).stones.map(nm));
  }
  return {
    ...base,
    ...insightFacts(before, move),
    pass: false,
    ends: false,
    point: nm(move.pt),
    captured: info.captured.map(nm).sort(),
    ko: info.ko >= 0,
    atari,
    saved: [...new Set(saved)].sort(),
    selfAtari: info.libs === 1 && info.captured.length === 0,
    line: 1 + Math.min(move.pt % n, Math.floor(move.pt / n), n - 1 - (move.pt % n), n - 1 - Math.floor(move.pt / n)),
  };
}

/** KataGo's verdict: its score estimate, its own first choice, and the next-best move's estimate. */
function engineFacts(before: GoState, move: GoMove, search: Searched): Pick<GoPacket, "lead" | "top" | "altLead"> {
  const top = search.best && search.best.pt !== move.pt ? moveNotation(before, search.best) : null;
  const alt = search.candidates.find((c) => c.move.pt !== move.pt);
  const altName = alt ? moveNotation(before, alt.move) : null;
  const altLead = altName && search.leads ? search.leads[altName] : undefined;
  return { lead: half(search.lead!), top, ...(altLead !== undefined ? { altLead: half(altLead) } : {}) };
}

/** "Black is ahead by about 2.5 points" from the mover's margin. */
export function leadWords(p: Pick<GoPacket, "lead" | "player">): string | null {
  if (p.lead === undefined) return null;
  const who = PLAYER_NAMES[p.lead >= 0 ? p.player : 1 - p.player];
  const pts = Math.abs(p.lead);
  if (pts === 0) return "the score is level, komi included";
  return `${who} is ahead by ${pts === 0.5 ? "about half a point" : `about ${pts} point${pts === 1 ? "" : "s"}`}, komi included`;
}

/** How much better the played move is than the next best, in points (KataGo), or null. */
function edge(p: GoPacket): number | null {
  return p.lead === undefined || p.altLead === undefined ? null : Math.max(0, Math.round(p.lead - p.altLead));
}

/** KataGo's verdict on the move, in plain words. Replaces the generic win-chance line. */
function engineLine(p: GoPacket): string | null {
  if (p.lead === undefined) return null;
  // Key-moment sentences only (the generic "next choice" line is replaced below).
  const parts: string[] = smartLines({ ...p, legalMoveCount: 1 }, PLAYER_NAMES);
  const alt = p.candidates.find((c) => c.notation !== p.notation);
  const gap = edge(p);
  if (p.legalMoveCount > 1 && !p.pass) {
    if (p.top) parts.push(`KataGo slightly preferred ${p.top}; in the first moves the bots pick among near-equal moves so that games differ.`);
    else if (alt && gap !== null && gap >= 1) parts.push(`KataGo's first choice. Its next best, ${alt.notation}, would be about ${gap} point${gap === 1 ? "" : "s"} worse.`);
    else if (alt) parts.push(`KataGo's first choice, with ${alt.notation} about as good.`);
  }
  parts.push(`KataGo's estimate now: ${leadWords(p)}, and ${possessive(PLAYER_NAMES[p.player])} chance to win is ${p.winPct}%.`);
  return parts.join(" ");
}

const stones = (k: number) => (k === 1 ? "1 stone" : `${k} stones`);

export function explainMove(p: GoPacket): MoveText {
  const who = PLAYER_NAMES[p.player];
  const foe = PLAYER_NAMES[1 - p.player];
  if (p.pass) {
    return {
      what: p.ends ? `${who} passes too, so the game ends and the board is counted.` : `${who} passes.`,
      why: p.ends ? "Two passes in a row end the game." : "A player may pass instead of placing a stone, usually when no move gains anything.",
      smart: (p.lead !== undefined ? engineLine(p) : smartLines(p, PLAYER_NAMES).join(" ")) || null,
    };
  }
  let what = `${who} plays ${p.point}.`;
  if (p.captured.length) what += ` That captures ${stones(p.captured.length)} of ${foe}'s.`;
  if (p.atari.length) what += ` ${foe}'s ${p.atari.length === 1 ? `group at ${p.atari[0][0]}` : "groups"} now ${p.atari.length === 1 ? "has" : "have"} one liberty left.`;
  const why: string[] = ["A stone may go on any empty point that is not suicide or an immediate ko recapture."];
  if (p.captured.length) why.push("Taking the last liberty of a group captures the whole group.");
  if (p.ko) why.push(`${foe} may not recapture straight back on the next turn (ko).`);
  const smart = p.lead !== undefined ? [engineLine(p) ?? ""].filter(Boolean) : smartLines(p, PLAYER_NAMES);
  return { what, insight: insightLine(p), why: why.join(" "), smart: smart.length ? smart.join(" ") : null };
}

/** Layer 1b: liberties in plain words, and the count after a capture. */
function insightLine(p: GoPacket): string | null {
  const ins = p.insight;
  if (!ins) return null;
  const who = PLAYER_NAMES[p.player];
  const foe = PLAYER_NAMES[1 - p.player];
  const parts: string[] = [];
  if (ins.stillAtari.length) parts.push(`${who}'s ${ins.stillAtari.length === 1 ? `group at ${ins.stillAtari[0]} is` : `groups at ${list(ins.stillAtari)} are`} still in atari, so ${foe} can capture next move.`);
  if (ins.squeezed.length) parts.push(`${foe}'s ${ins.squeezed.length === 1 ? `group at ${ins.squeezed[0]} is` : `groups at ${list(ins.squeezed)} are`} down to two liberties.`);
  // A raw count of the board mid-game misleads (open areas count for nobody), so only KataGo's estimate is quoted, in the engine line.
  return insightText(parts);
}

export function checkTextAgainstPacket(text: string, p: GoPacket): string[] {
  const problems = checkNumbers(text, [...basePacketNumbers(p), ...(p.lead === undefined ? [] : String(Math.abs(p.lead)).split(".")), ...(edge(p) === null ? [] : [edge(p)!])]);
  const allowed = new Set<string>([...(p.point ? [p.point] : []), ...(p.top ? [p.top] : []), ...p.captured, ...p.atari.flat(), ...p.saved, ...(p.insight ? [...p.insight.stillAtari, ...p.insight.squeezed] : []), ...p.candidates.map((c) => c.notation)]);
  for (const x of text.match(/\b[a-hj][1-9]\b/g) ?? []) if (!allowed.has(x)) problems.push(`point ${x} is not in the facts`);
  return problems;
}

export function strategyTags(p: GoPacket): StrategyTag[] {
  const foe = PLAYER_NAMES[1 - p.player];
  if (p.pass) return [{ id: "quiet", label: p.ends ? "Game over" : "Pass", detail: p.ends ? "Both players agree there is nothing left to gain." : `Nothing worth playing. If ${foe} also passes, the game is counted.` }];
  const tags: StrategyTag[] = [];
  if (p.captured.length) tags.push({ id: "capture", label: "Capture", detail: `${stones(p.captured.length)} off the board.` });
  if (p.ko) tags.push({ id: "king", label: "Ko", detail: `${foe} cannot take back at once and must play elsewhere first, often a threat that ${PLAYER_NAMES[p.player]} has to answer.` });
  if (p.atari.length >= 2) tags.push({ id: "multi", label: "Double atari", detail: `Two ${foe} groups are down to one liberty. Only one can be saved.` });
  else if (p.atari.length === 1) tags.push({ id: "threat", label: "Atari", detail: `${foe}'s ${stones(p.atari[0].length)} can be captured next turn unless ${foe} adds liberties.` });
  if (p.saved.length) tags.push({ id: "safe", label: "Escape", detail: `Gives ${stones(p.saved.length)} that were in atari more liberties.` });
  if (p.selfAtari) tags.push({ id: "risk", label: "Self-atari", detail: `The stone's group has only one liberty, so ${foe} can capture it next turn. Sometimes a deliberate sacrifice.` });
  if (tags.length === 0) {
    if (p.ply < 6) {
      const where = p.line === undefined ? "" : p.line >= 5 ? "On the centre point. " : `On the ${["first", "second", "third", "fourth"][p.line - 1]} line from the edge. `;
      tags.push({ id: "quiet", label: "Opening", detail: `${where}Early stones stake out room for later groups.` });
    } else {
      tags.push({ id: "quiet", label: "Build up", detail: "No capture or atari: a move about space and shape." });
    }
  }
  return tags;
}

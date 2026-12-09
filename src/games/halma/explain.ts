import type { PlayerId } from "../../core/game";
import { measure, numWord, whyNotWith, type Fact, type WhyRules } from "../../core/why-not";
import type { SearchResult } from "../../bots/mcts";
import { insightText } from "../../core/insight";
import { basePacketNumbers, checkNumbers, smartLines, type BasePacket, type MoveText, type StrategyTag } from "../../core/packet";
import { applyMove, distance, gain, inTarget, legalMoves, moveNotation, moveRuleIds, movesFor, NAMES, PLAYER_NAMES, rowsLeft, target, type HalmaMove, type HalmaState, halmaEngine } from "./engine";

export interface HalmaPacket extends BasePacket {
  from: string;
  to: string;
  hops: number;
  path: string[];
  /** Rows gained toward the far point (negative means backwards). */
  rows: number;
  /** The moved peg was the furthest behind. */
  straggler: boolean;
  /** Pegs in the far point after the move, for mover and opponent. */
  home: { mine: number; theirs: number; of: number };
  /** Best rows one move could gain next turn, before and after, for each side. */
  nextBest: { mine: number; mineBefore: number; theirs: number; theirsBefore: number };
  /** Race count: total rows left for each side after the move. */
  race: { mine: number; theirs: number };
  /** What the move changed (see insightFacts). */
  insight?: HalmaInsight;
}

export interface HalmaInsight {
  /** Race count before the move: rows each side still needs. */
  raceBefore: { mine: number; theirs: number };
}

const WHY_RULES: WhyRules<HalmaState, HalmaMove> = {
  turn: (s) => s.toMove,
  moves: legalMoves,
  apply: applyMove,
  result: (s) => halmaEngine.result(s),
  notation: (_s, m) => moveNotation(m),
  names: PLAYER_NAMES,
};

/** Facts to compare moves by: how far the mover's pegs still have to go. */
function moveFacts(before: HalmaState, move: HalmaMove): Fact[] {
  const me = before.toMove;
  const after = applyMove(before, move);
  return [measure("race", 50, distance(after, me), "low", (a, p, pn) => `It would leave ${PLAYER_NAMES[me]} ${a} rows to go, against ${p} after ${pn}.`)];
}

/** Why the bot passed over `alt`: the first engine fact that tells it apart from the move played. */
export function whyNot(before: Parameters<typeof WHY_RULES.apply>[0], played: Parameters<typeof WHY_RULES.apply>[1], alt: string): string | null {
  return whyNotWith(WHY_RULES, before, played, alt, moveFacts);
}

/** Engine facts: the race before the move, to tell when the lead changes hands. */
export function insightFacts(before: HalmaState, move: HalmaMove): { insight: HalmaInsight } {
  void move;
  const p = before.toMove;
  return { insight: { raceBefore: { mine: distance(before, p), theirs: distance(before, (1 - p) as PlayerId) } } };
}

/** Layer 1b: the race in plain words when the lead changes hands or a long chain jumps it. */
function insightLine(p: HalmaPacket): string | null {
  const ins = p.insight;
  if (!ins) return null;
  const who = PLAYER_NAMES[p.player];
  const foe = PLAYER_NAMES[1 - p.player];
  const lead = p.race.theirs - p.race.mine;
  const before = ins.raceBefore.theirs - ins.raceBefore.mine;
  // The other side moves next, so a level count leaves them a move ahead.
  if (lead >= 3 && before <= 0) return insightText([`${who} takes the lead in the race: ${p.race.mine} rows to go against ${p.race.theirs} for ${foe}.`]);
  if (p.hops >= 3) return insightText([lead === 0 ? `The race is level at ${p.race.mine} rows each.` : `${lead > 0 ? who : foe} leads the race, ${Math.min(p.race.mine, p.race.theirs)} rows to go against ${Math.max(p.race.mine, p.race.theirs)}.`]);
  return null;
}

const best = (s: HalmaState, p: PlayerId) => movesFor({ ...s, toMove: p }, p).reduce((a, m) => Math.max(a, gain(p, m)), 0);

export function buildFactPacket(before: HalmaState, move: HalmaMove, search: SearchResult<HalmaMove>, prevMoverWinPct: number): HalmaPacket {
  const p = before.toMove;
  const foe = (1 - p) as PlayerId;
  const after = applyMove(before, move);
  const legal = legalMoves(before);
  const chosen = search.candidates.find((c) => c.move.from === move.from && c.move.to === move.to);
  const winPct = !chosen ? prevMoverWinPct : Math.round(chosen.winRate * 100);
  const m = p === 0 ? 1 : 2;
  const tgt = new Set(target(p, before.options));
  let rear = -1;
  for (let i = 0; i < before.board.length; i++) if (before.board[i] === m && !tgt.has(i)) rear = Math.max(rear, rowsLeft(p, i));
  return {
    ply: before.ply,
    player: p,
    notation: moveNotation(move),
    ruleIds: moveRuleIds(before, move),
    legalMoveCount: legal.length,
    candidates: search.candidates.slice(0, 3).map((c) => ({ notation: moveNotation(c.move), winRate: Math.round(c.winRate * 100), visits: c.visits })),
    winPct,
    p0WinPct: p === 0 ? winPct : 100 - winPct,
    swing: winPct - prevMoverWinPct,
    reaction: null,
    keyMoment: false,
    from: NAMES[move.from],
    to: NAMES[move.to],
    hops: move.path.length,
    path: move.path.map((i) => NAMES[i]),
    rows: gain(p, move),
    straggler: rowsLeft(p, move.from) === rear && gain(p, move) > 0,
    home: { mine: inTarget(after, p), theirs: inTarget(after, foe), of: tgt.size },
    nextBest: { mine: best(after, p), mineBefore: best(before, p), theirs: best(after, foe), theirsBefore: best(before, foe) },
    race: { mine: distance(after, p), theirs: distance(after, foe) },
    ...insightFacts(before, move)
  };
}

const rowsWord = (k: number) => (k === 1 ? "1 row" : `${k} rows`);

export function explainMove(p: HalmaPacket): MoveText {
  const who = PLAYER_NAMES[p.player];
  let what = p.hops
    ? `${who} hops from ${p.from} to ${p.to}${p.hops > 1 ? ` in a chain of ${p.hops} hops` : ""}`
    : `${who} steps from ${p.from} to ${p.to}`;
  what += p.rows > 0 ? `, ${rowsWord(p.rows)} closer to home.` : p.rows < 0 ? `, moving back ${rowsWord(-p.rows)}.` : ", sideways.";
  if (p.home.mine) what += ` ${p.home.mine} of ${p.home.of} pegs are home.`;
  const why: string[] = [];
  if (p.hops) why.push("A peg may hop over any neighbouring peg into the empty hole beyond, and keep hopping in the same turn.");
  else why.push("A peg may step to any neighbouring empty hole.");
  const smart = smartLines(p, PLAYER_NAMES);
  return { what, insight: insightLine(p), why: why.join(" "), smart: smart.length ? smart.join(" ") : null };
}

export function checkTextAgainstPacket(text: string, p: HalmaPacket): string[] {
  const problems = checkNumbers(text, basePacketNumbers(p));
  const allowed = new Set<string>([p.from, p.to, ...p.path, ...p.candidates.flatMap((c) => c.notation.split(/[x-]/))]);
  for (const x of text.match(/\b[a-y]1?[0-9]\b/g) ?? []) if (!allowed.has(x)) problems.push(`hole ${x} is not in the facts`);
  return problems;
}

export function strategyTags(p: HalmaPacket): StrategyTag[] {
  const who = PLAYER_NAMES[p.player];
  const foe = PLAYER_NAMES[1 - p.player];
  const tags: StrategyTag[] = [];
  if (p.hops >= 3) tags.push({ id: "multi", label: "Hop chain", detail: `${p.hops} hops in one turn, ${rowsWord(p.rows)} forward. Long chains are how races are won.` });
  else if (p.rows >= 4) tags.push({ id: "capture", label: "Big jump", detail: `${rowsWord(p.rows)} in one move.` });
  if (p.nextBest.mine > p.nextBest.mineBefore && p.nextBest.mine >= 4) tags.push({ id: "threat", label: "Builds a ladder", detail: `Next turn ${who} has a move that gains ${rowsWord(p.nextBest.mine)}. Pegs spaced one hole apart act as stepping stones.` });
  if (p.nextBest.theirs > p.nextBest.theirsBefore && p.nextBest.theirs >= 4) tags.push({ id: "risk", label: "Helps the other side", detail: `${foe} can now gain ${rowsWord(p.nextBest.theirs)} in one move, using this peg as a stepping stone.` });
  if (p.straggler) tags.push({ id: "safe", label: "Brings up the rear", detail: "Moves the peg furthest from home. A peg left behind costs many slow steps at the end." });
  if (p.rows < 0) tags.push({ id: "king", label: "Step back", detail: "Backward moves can set up a longer chain next turn." });
  if (tags.length === 0) tags.push({ id: "quiet", label: "Advance", detail: `Race count after the move: ${who} needs ${p.race.mine} more rows, ${foe} ${p.race.theirs}.` });
  return tags;
}

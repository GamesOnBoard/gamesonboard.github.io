import type { SearchResult } from "../../bots/mcts";
import { measure, numWord, whyNotWith, type Fact, type WhyRules } from "../../core/why-not";
import { insightText } from "../../core/insight";
import { basePacketNumbers, checkNumbers, list, smartLines, type BasePacket, type MoveText, type StrategyTag } from "../../core/packet";
import {
  applyMove,
  attackers,
  seatsOf,
  extraRoll,
  HOME,
  isSafe,
  isStar,
  LAST_TRACK,
  legalMovesInfo,
  moveNotation,
  PLAYER_NAMES,
  toGo,
  trackIndex,
  tryMove,
  winChances,
  YARD,
  type LudoMove,
  type LudoState, gameResult
} from "./engine";

export interface LudoPacket extends BasePacket {
  die: number;
  token: number;
  from: number;
  to: number;
  /** Seats whose tokens were sent back to the yard. */
  captured: number[];
  entered: boolean;
  reachedHome: boolean;
  intoHomeColumn: boolean;
  landedSafe: boolean;
  landedStar: boolean;
  /** Why the player rolls again, if they do. */
  again: "six" | "capture" | "home" | null;
  /** Rivals that could hit the moved token next turn, by seat, with the number they need. */
  threatsTo: Array<{ seat: number; distance: number }>;
  /** Rival tokens the moved token could hit next turn (seat, distance). */
  targets: Array<{ seat: number; distance: number }>;
  /** Squares left for the moved token. */
  toGo: number;
  /** Tokens home per seat after the move. */
  homeCounts: number[];
  ruleSixesCapped: boolean;
  /** When no token could move: what held each kind of token back. */
  stuck: { yard: boolean; column: boolean; blocked: boolean } | null;
  /** What the move changed (see insightFacts). */
  insight?: LudoInsight;
}

export interface LudoInsight {
  /** Seats that could have hit the moved token where it stood, and can no longer. */
  escaped: number[];
  /** Squares each seat in play still has to travel, all tokens together (a token in the yard counts as the whole way). */
  distance: Array<{ seat: number; squares: number }>;
}

const WHY_RULES: WhyRules<LudoState, LudoMove> = {
  turn: (s) => s.toMove,
  moves: (s) => legalMovesInfo(s).moves,
  apply: applyMove,
  result: gameResult,
  notation: (s, m) => moveNotation(m, s),
  names: PLAYER_NAMES,
  repliesKnown: false,
};

/** Facts to compare moves by: a capture, a token brought out or home, and tokens left within reach. */
function moveFacts(before: LudoState, move: LudoMove): Fact[] {
  const n = moveNotation(move, before);
  const seat = before.toMove;
  const step = move.token >= 0 ? tryMove(before, seat, move.token, move.die) : null;
  if (!step) return [];
  const after = applyMove(before, move);
  const facts: Fact[] = [];
  if (step.captures.length) facts.push({ key: "capture", rank: 80, miss: `It does not capture; ${n} sends a ${list([...new Set(step.captures)].map((q) => PLAYER_NAMES[q]))} token back.` });
  if (step.to === HOME) facts.push({ key: "home", rank: 65, miss: `It does not bring a token home; ${n} does.` });
  if (step.from === YARD) facts.push({ key: "out", rank: 60, miss: `It does not bring a token out of the yard; ${n} does.` });
  if (step.to <= LAST_TRACK) {
    const hunters = [...new Set(attackers(after, seat, trackIndex(seat, step.to)).map((a) => PLAYER_NAMES[a.seat]))];
    if (hunters.length) facts.push({ key: "reach", rank: 70, bad: `It would leave the moved token within one throw of ${list(hunters)}.` });
  }
  const escaped = insightFacts(before, move).insight.escaped.map((q) => PLAYER_NAMES[q]);
  if (escaped.length) facts.push({ key: "escape", rank: 68, miss: `It leaves a token within one throw of ${list(escaped)}; ${n} moves it away.` });
  return facts;
}

/** Why the bot passed over `alt`: the first engine fact that tells it apart from the move played. */
export function whyNot(before: Parameters<typeof WHY_RULES.apply>[0], played: Parameters<typeof WHY_RULES.apply>[1], alt: string): string | null {
  return whyNotWith(WHY_RULES, before, played, alt, moveFacts);
}

/** Engine facts: hunters the moved token got away from, and the race in squares. */
export function insightFacts(before: LudoState, move: LudoMove): { insight: LudoInsight } {
  const seat = before.toMove;
  const after = applyMove(before, move);
  const step = move.token >= 0 ? tryMove(before, seat, move.token, move.die) : null;
  let escaped: number[] = [];
  if (step && step.from >= 0 && step.from <= LAST_TRACK) {
    const was = new Set(attackers(before, seat, trackIndex(seat, step.from)).map((a) => a.seat));
    const onTrack = step.to >= 0 && step.to <= LAST_TRACK;
    const now = new Set(onTrack ? attackers(after, seat, trackIndex(seat, step.to)).map((a) => a.seat) : []);
    escaped = [...was].filter((q) => !now.has(q) && !step.captures.includes(q)).sort();
  }
  const distance = seatsOf(before.options).map((q) => ({ seat: q, squares: after.tokens[q].reduce((a, t) => a + toGo(t), 0) }));
  return { insight: { escaped, distance } };
}

/** Layer 1b: getting away from a hunter, and the race after a capture. */
function insightLine(p: LudoPacket): string | null {
  const ins = p.insight;
  if (!ins || p.token < 0) return null;
  const parts: string[] = [];
  if (ins.escaped.length) parts.push(`The token gets away from ${list(ins.escaped.map((q) => PLAYER_NAMES[q]))}, who could have landed on it.`);
  if (p.captured.length) {
    const order = [...ins.distance].sort((a, b) => a.squares - b.squares);
    parts.push(`Squares still to travel: ${order.map((d) => `${PLAYER_NAMES[d.seat]} ${d.squares}`).join(", ")}.`);
  }
  return insightText(parts);
}

export function buildFactPacket(before: LudoState, move: LudoMove, search: SearchResult<LudoMove>, prevMoverWinPct: number): LudoPacket {
  const info = legalMovesInfo(before);
  const seat = before.toMove;
  const after = applyMove(before, move);
  const step = move.token >= 0 ? tryMove(before, seat, move.token, move.die) : null;
  const notation = moveNotation(move, before);
  const chances = winChances(after).map((c) => Math.round(c * 100));
  const chosen = search.candidates.find((c) => c.move.token === move.token);
  const winPct = info.moves.length === 1 || !chosen ? chances[seat] : Math.round(chosen.winRate * 100);
  const to = step ? step.to : -1;
  const onTrack = step && to >= 0 && to <= LAST_TRACK;
  const idx = onTrack ? trackIndex(seat, to) : -1;
  const targets: Array<{ seat: number; distance: number }> = [];
  if (onTrack) {
    for (let d = 1; d <= 6; d++) {
      if (to + d > LAST_TRACK) break;
      const t = trackIndex(seat, to + d);
      if (isSafe(after.options, t)) continue;
      for (const q of [0, 1, 2, 3]) {
        if (q === seat) continue;
        if (after.tokens[q].some((p) => p >= 0 && p <= LAST_TRACK && trackIndex(q, p) === t)) targets.push({ seat: q, distance: d });
      }
    }
  }
  const ruleIds = ["roll"];
  let stuck: LudoPacket["stuck"] = null;
  if (move.token < 0) {
    const mine = before.tokens[seat];
    stuck = {
      yard: mine.some((p) => p === YARD),
      column: mine.some((p) => p > LAST_TRACK && p < HOME),
      blocked: mine.some((p) => p >= 0 && p <= LAST_TRACK),
    };
    if (stuck.yard) ruleIds.push("enter");
    if (stuck.column) ruleIds.push("home");
    if (stuck.blocked && before.options.blocks) ruleIds.push("block");
  }
  if (step?.from === YARD) ruleIds.push("enter");
  if (step && step.captures.length) ruleIds.push("capture");
  if (onTrack && isSafe(after.options, idx)) ruleIds.push("safe");
  if (step && step.to > LAST_TRACK) ruleIds.push("home");
  const again = extraRoll(before, move, step);
  if (move.die === 6) ruleIds.push("six");
  if (again === "capture" || again === "home") ruleIds.push("bonus");
  if (before.ply === 0) ruleIds.unshift("setup");
  return {
    ply: before.ply,
    player: seat,
    notation,
    ruleIds,
    legalMoveCount: info.moves.length,
    candidates: search.candidates.slice(0, 3).map((c) => ({ notation: moveNotation(c.move, before), winRate: Math.round(c.winRate * 100), visits: c.visits })),
    winPct,
    p0WinPct: chances[0],
    winPcts: chances,
    swing: winPct - prevMoverWinPct,
    reaction: null,
    keyMoment: false,
    die: move.die,
    token: move.token,
    from: step ? step.from : -1,
    to,
    captured: step ? step.captures : [],
    entered: step?.from === YARD,
    reachedHome: to === HOME,
    intoHomeColumn: Boolean(step && step.from <= LAST_TRACK && step.to > LAST_TRACK && step.to < HOME),
    landedSafe: Boolean(onTrack && isSafe(after.options, idx)),
    landedStar: Boolean(onTrack && isStar(idx) && after.options.safeStars),
    again: again === "six" && before.sixes >= 2 ? null : again,
    threatsTo: onTrack ? attackers(after, seat, idx) : [],
    targets,
    toGo: step ? toGo(step.to) : 0,
    homeCounts: [0, 1, 2, 3].map((q) => after.tokens[q].filter((p) => p === HOME).length),
    ruleSixesCapped: move.die === 6 && before.sixes >= 2,
    stuck,
    ...insightFacts(before, move)
  };
}

const AGAIN = {
  six: "The 6 earns another roll.",
  capture: "The capture earns a bonus roll.",
  home: "Bringing a token home earns a bonus roll.",
};

export function explainMove(p: LudoPacket): MoveText {
  const who = PLAYER_NAMES[p.player];
  let what: string;
  if (p.token < 0) {
    what = `${who} rolls a ${p.die} but no token can move, so the roll is lost.`;
  } else if (p.entered) {
    what = `${who} rolls a 6 and brings token ${p.token + 1} out onto the start square.`;
  } else if (p.reachedHome) {
    what = `${who} rolls a ${p.die} and brings token ${p.token + 1} home.`;
  } else {
    what = `${who} rolls a ${p.die} and moves token ${p.token + 1} forward ${p.die} square${p.die === 1 ? "" : "s"}${p.intoHomeColumn ? " into the home column" : ""}.`;
    if (p.captured.length) what += ` It lands on ${list(p.captured.map((q) => PLAYER_NAMES[q]))}'s token and sends it back to the yard.`;
  }
  if (p.again) what += ` ${AGAIN[p.again]}`;

  const why: string[] = [];
  if (p.token < 0) {
    const s = p.stuck;
    if (s?.yard) why.push("Tokens in the yard can only come out on a 6.");
    if (s?.column) why.push("Tokens in the home column need an exact roll to reach the centre.");
    if (s?.blocked) why.push("Every token on the track was blocked or would have overshot the centre.");
  } else if (p.entered) why.push("A 6 lets a token leave the yard onto its start square.");
  else why.push("Each roll moves one token forward that many squares.");
  if (p.captured.length) why.push("Landing exactly on a rival's token, off the safe squares, sends it home to its yard.");
  if (p.landedSafe && !p.entered) why.push(p.landedStar ? "Star squares are safe: nobody can be captured there." : "Start squares are safe.");
  if (p.reachedHome) why.push("The centre needs an exact roll, and this was it.");
  if (p.ruleSixesCapped) why.push("That was a third 6 in a row, so the turn passes after it.");
  if (p.legalMoveCount === 1 && p.token >= 0) why.push(`This was ${who}'s only legal move.`);

  const smart = smartLines(p, PLAYER_NAMES, true);
  return { what, insight: insightLine(p), why: why.join(" "), smart: smart.length ? smart.join(" ") : null };
}

export function checkTextAgainstPacket(text: string, p: LudoPacket): string[] {
  const problems = checkNumbers(text, [...basePacketNumbers(p), p.toGo]);
  const race = text.match(/Squares still to travel: ([^.]*)\./);
  if (race) {
    const ok = new Set((p.insight?.distance ?? []).map((d) => `${PLAYER_NAMES[d.seat]} ${d.squares}`));
    for (const part of race[1].split(", ")) if (!ok.has(part)) problems.push(`"${part}" is not in the facts`);
  }
  return problems;
}

export function strategyTags(p: LudoPacket): StrategyTag[] {
  const who = PLAYER_NAMES[p.player];
  const tags: StrategyTag[] = [];
  if (p.token < 0) return [{ id: "only", label: "Stuck", detail: `${who} has nothing that can use a ${p.die}.` }];
  if (p.legalMoveCount === 1) tags.push({ id: "only", label: "Only move", detail: "No other token could use this roll." });
  if (p.captured.length) tags.push({ id: "capture", label: "Capture", detail: `${list(p.captured.map((q) => PLAYER_NAMES[q]))} must start that token over from the yard.` });
  if (p.entered) tags.push({ id: "king", label: "New token out", detail: "More tokens on the board means more choices for every roll." });
  if (p.reachedHome) tags.push({ id: "king", label: "Home", detail: `${who} has ${p.homeCounts[p.player]} of 4 tokens home.` });
  else if (p.intoHomeColumn) tags.push({ id: "safe", label: "Safe in the home column", detail: `Nobody can capture it now; ${p.toGo} squares to go.` });
  if (p.targets.length) {
    const t = p.targets[0];
    tags.push({ id: "threat", label: "Chase", detail: `Now ${t.distance} behind ${PLAYER_NAMES[t.seat]}'s token: a ${t.distance} next turn would capture it.` });
  }
  if (p.threatsTo.length) {
    const seats = [...new Set(p.threatsTo.map((a) => PLAYER_NAMES[a.seat]))];
    const nums = [...new Set(p.threatsTo.map((a) => a.distance))].sort();
    tags.push({ id: "risk", label: "In range", detail: `${list(seats)} could capture it with a ${list(nums.map(String))}.` });
  } else if (p.landedSafe && !p.entered) {
    tags.push({ id: "safe", label: "Safe square", detail: "It cannot be captured while it stays here." });
  } else if (!p.reachedHome && !p.intoHomeColumn && tags.length === 0) {
    tags.push({ id: "quiet", label: "Advance", detail: "Out of reach of every rival token for now." });
  }
  return tags;
}

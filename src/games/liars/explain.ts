import { basePacketNumbers, checkNumbers, smartLines, type BasePacket, type MoveText, type StrategyTag } from "../../core/packet";
import { measure, whyNotWith, type Fact, type WhyRules } from "../../core/why-not";
import { insightText, count, possessive } from "../../core/insight";
import { ownCount, type LiarsSearch } from "./bot";
import { bidText, challengeLoser, countFor, moveNotation, moveRuleIds, numWord, PLAYER_NAMES, type LiarsMove, type LiarsState, legalMoves, gameResult, applyMove } from "./engine";

export interface LiarsPacket extends BasePacket {
  kind: "bid" | "liar" | "spot";
  bid: { q: number; f: number } | null;
  /** The bid being challenged. */
  standing: { q: number; f: number; by: number } | null;
  /** True count of the challenged face across both cups. */
  actual: number | null;
  loser: number | null;
  /** Matching dice in the mover's own cup for the face bid or challenged. */
  own: number;
  /** The mover's estimate, in percent, that the standing bid was true. */
  standingTrue: number | null;
  /** Dice per player after the move. */
  diceLeft: number[];
  /** The mover holds none of the face they bid. */
  bluff: boolean;
  wild: boolean;
  round: number;
}

const WHY_RULES: WhyRules<LiarsState, LiarsMove> = {
  turn: (s) => s.toMove,
  moves: legalMoves,
  // A challenge's next roll is not known in advance, so only bids are played out here.
  apply: (s, m) => (m.kind === "bid" ? applyMove(s, m) : s),
  result: gameResult,
  notation: (_s, m) => moveNotation(m),
  names: PLAYER_NAMES,
  repliesKnown: false,
};

/** Facts to compare bids by: how many matching dice must come from the other cup (only the mover's own dice are used). */
function moveFacts(before: LiarsState, move: LiarsMove): Fact[] {
  if (move.kind !== "bid") return [];
  const foe = PLAYER_NAMES[1 - before.toMove];
  const need = Math.max(0, move.q - ownCount(before, before.toMove, move.f));
  return [measure("need", 50, need, "low", (a, p, pn) => `It would need ${count(a, "matching die", "matching dice")} from ${possessive(foe)} cup, against ${p === 0 ? "none" : numWord(p)} for ${pn}.`)];
}

/** Why the bot passed over `alt`: the first engine fact that tells it apart from the move played. */
export function whyNot(before: Parameters<typeof WHY_RULES.apply>[0], played: Parameters<typeof WHY_RULES.apply>[1], alt: string): string | null {
  return whyNotWith(WHY_RULES, before, played, alt, moveFacts);
}

export function buildFactPacket(before: LiarsState, move: LiarsMove, search: LiarsSearch, prevMoverWinPct: number): LiarsPacket {
  const seat = before.toMove;
  const key = moveNotation(move);
  const chosen = search.candidates.find((c) => moveNotation(c.move) === key);
  const winPct = Math.round((chosen ? chosen.winRate : prevMoverWinPct / 100) * 100);
  const challenge = move.kind !== "bid";
  const loser = challenge ? challengeLoser(before, move.kind as "liar" | "spot") : null;
  const diceLeft = [before.dice[0].length, before.dice[1].length];
  if (loser !== null) diceLeft[loser]--;
  const f = move.kind === "bid" ? move.f : before.bid!.f;
  return {
    ply: before.ply,
    player: seat,
    notation: key,
    ruleIds: moveRuleIds(before, move),
    legalMoveCount: search.candidates.length,
    candidates: search.candidates.slice(0, 3).map((c) => ({ notation: moveNotation(c.move), winRate: Math.round(c.winRate * 100), visits: c.visits })),
    winPct,
    p0WinPct: seat === 0 ? winPct : 100 - winPct,
    swing: winPct - prevMoverWinPct,
    reaction: null,
    keyMoment: false,
    kind: move.kind,
    bid: move.kind === "bid" ? { q: move.q, f: move.f } : null,
    standing: before.bid ? { ...before.bid } : null,
    actual: challenge ? countFor(before, before.bid!.f) : null,
    loser,
    own: ownCount(before, seat, f),
    standingTrue: search.standingTrue === null ? null : Math.round(search.standingTrue * 100),
    diceLeft,
    bluff: move.kind === "bid" && ownCount(before, seat, move.f) === 0,
    wild: before.options.wildOnes,
    round: before.round,
  };
}

/** Layer 1b: what a bid asks of the hidden cup, and the dice count after a challenge. */
function insightLine(p: LiarsPacket): string | null {
  const who = PLAYER_NAMES[p.player];
  const foe = PLAYER_NAMES[1 - p.player];
  if (p.kind === "bid" && p.bid) {
    const need = p.bid.q - p.own;
    const hidden = p.diceLeft[1 - p.player];
    const face = `${p.bid.f}${p.own === 1 ? "" : "s"}`;
    const holds = p.own === 0 ? `${who} holds no ${p.bid.f}s${p.wild && p.bid.f !== 1 ? " or ones" : ""}` : `${who} holds ${numWord(p.own)} ${face}${p.wild && p.bid.f !== 1 ? " counting ones" : ""}`;
    if (need <= 0) return `${holds}, so the bid is already true from ${who}'s own cup.`;
    return `${holds}, so the bid needs ${numWord(need)} more among ${foe}'s ${numWord(hidden)} hidden ${hidden === 1 ? "die" : "dice"}.`;
  }
  if (p.loser !== null) return insightText([`Dice left: ${who} ${p.diceLeft[p.player]}, ${foe} ${p.diceLeft[1 - p.player]}.`]);
  return null;
}

export function explainMove(p: LiarsPacket): MoveText {
  const who = PLAYER_NAMES[p.player];
  const foe = PLAYER_NAMES[1 - p.player];
  let what: string;
  if (p.kind === "bid") what = `${who} bids ${bidText(p.bid!)}${p.standing ? "" : " to open the round"}.`;
  else {
    const b = p.standing!;
    const call = p.kind === "liar" ? `calls ${foe}'s bid of ${bidText(b)} a lie` : `says ${foe}'s bid of ${bidText(b)} is spot on`;
    what = `${who} ${call}. Both cups are lifted: there ${p.actual === 1 ? "is" : "are"} ${numWord(p.actual!)} ${b.f}${p.actual === 1 ? "" : "s"}${p.wild && b.f !== 1 ? " counting wild ones" : ""}. ${PLAYER_NAMES[p.loser!]} loses a die.`;
  }
  const why: string[] = [];
  if (p.kind === "bid") why.push(p.standing ? "Each bid must name more dice, or the same number of dice showing a higher number." : "The player who starts a round may open with any bid.");
  else if (p.kind === "liar") why.push("Calling a lie ends the round. If the bid holds, the caller loses a die; if it falls short, the bidder does.");
  else why.push("A spot-on call wins only if the count is exactly the bid. Otherwise the caller loses a die.");
  if (p.wild) why.push("Ones are wild: a 1 counts as whatever number is bid.");
  const smart = smartLines(p, PLAYER_NAMES, false, false);
  if (p.standingTrue !== null && p.kind !== "bid") smart.unshift(`From its own cup, ${who}'s bot gave the bid a ${p.standingTrue}% chance of being true.`);
  return { what, insight: insightLine(p), why: why.join(" "), smart: smart.length ? smart.join(" ") : null };
}

export function checkTextAgainstPacket(text: string, p: LiarsPacket): string[] {
  return checkNumbers(text, [...basePacketNumbers(p), ...(p.standingTrue !== null ? [p.standingTrue] : [])]);
}

export function strategyTags(p: LiarsPacket): StrategyTag[] {
  const who = PLAYER_NAMES[p.player];
  if (p.kind !== "bid") {
    const right = p.loser !== p.player;
    const call: StrategyTag = { id: right ? "capture" : "risk", label: right ? "Good call" : "Bad call", detail: `${who} ${right ? "was right" : "was wrong"}: ${p.actual} counted against a bid of ${p.standing!.q}.` };
    if (p.kind === "spot") return [call, { id: "threat", label: "Spot-on call", detail: "Claims the count is exactly the bid: a long shot that pays only on an exact match." }];
    return [call];
  }
  if (p.bluff) return [{ id: "risk", label: "Bluff", detail: `${who} holds no ${p.bid!.f}s${p.wild ? " or 1s" : ""} at all.` }];
  if (!p.standing) return [{ id: "quiet", label: "Opening bid", detail: `${who} holds ${p.own} that count for this bid.` }];
  if (p.standing.f === p.bid!.f) return [{ id: "threat", label: "Raise the count", detail: `${who} holds ${p.own} of these, so pushes the count higher.` }];
  if (p.own >= 2) return [{ id: "safe", label: "Switch to strength", detail: `${who} moves to a number it holds ${p.own} of.` }];
  return [{ id: "quiet", label: "Small raise", detail: "The cheapest bid that keeps the round going." }];
}

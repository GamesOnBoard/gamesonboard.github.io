import type { SearchResult } from "../../bots/mcts";
import { insightText } from "../../core/insight";
import { list, smartLines, type BasePacket, type MoveText, type StrategyTag } from "../../core/packet";
import type { GinCandidate } from "./bot";
import { applyMove, KNOCK_LIMIT, bestMelds, cardName, deadwoodOf, moveNotation, moveRuleIds, PLAYER_NAMES, target, type GinMove, type GinState } from "./engine";

export interface GinPacket extends BasePacket {
  hand: number;
  draw: "stock" | "discard" | null;
  /** The upcard taken, or the card discarded. */
  card: string | null;
  /** The upcard taken joins a meld. */
  makesMeld: boolean;
  knock: boolean;
  gin: boolean;
  /** Mover's deadwood after this move (after the best discard, for draws). */
  deadwood: number;
  /** Deadwood with the next-best choice, if different. */
  nextDeadwood: { notation: string; deadwood: number } | null;
  stockLeft: number;
  handEnd: { winner: string | null; points: number; gin: boolean; undercut: boolean; deadwood: number[]; layoffs: string[]; scores: number[]; dead: boolean } | null;
  scores: number[];
  /** What the move changed (see insightFacts). */
  insight?: GinInsight;
}

export interface GinInsight {
  /** Knocking is allowed under these rules. */
  knocking: boolean;
}

/** Engine facts: whether knocking is in play. */
export function insightFacts(before: GinState, move: GinMove): { insight: GinInsight } {
  void move;
  return { insight: { knocking: !before.options.ginOnly } };
}

/** Layer 1b: how far the hand is from a knock, and a stock running out. */
function insightLine(p: GinPacket): string | null {
  const ins = p.insight;
  if (!ins || p.draw !== null || p.knock || p.gin || p.handEnd) return null;
  const who = PLAYER_NAMES[p.player];
  const parts: string[] = [];
  if (ins.knocking && p.deadwood <= KNOCK_LIMIT) parts.push(`${who} could knock now, with ${p.deadwood} in deadwood, but plays on for a lower count or gin.`);
  else if (ins.knocking && p.deadwood <= KNOCK_LIMIT + 10) parts.push(`${who} must cut ${p.deadwood - KNOCK_LIMIT} more from the deadwood to be allowed to knock.`);
  if (p.stockLeft <= 6) parts.push(`${p.stockLeft} cards are left in the stock; at 2 the hand is dead.`);
  return insightText(parts);
}

/** Rough match chance from the scores and the deadwood race. Guess, to tune. */
function chance(s: GinState, seat: number, myDead: number): number {
  const opp = deadwoodOf(s.hands[1 - seat]);
  const diff = s.scores[seat] - s.scores[1 - seat] + (opp - myDead) * 0.8;
  const left = Math.max(20, target(s.options) - Math.max(...s.scores));
  return Math.round(100 / (1 + Math.exp(-diff / (left / 2.5))));
}

export function buildFactPacket(before: GinState, move: GinMove, search: SearchResult<GinMove> & { options: GinCandidate[] }, prevMoverWinPct: number): GinPacket {
  const seat = before.toMove;
  const after = applyMove(before, move);
  const mine = search.options[0];
  const next = search.options.find((o) => o !== mine && moveNotation(before, o.move) !== moveNotation(before, mine.move));
  const winPct = Math.min(99, Math.max(1, chance(before, seat, mine.deadwood)));
  let handEnd: GinPacket["handEnd"] = null;
  if (move.kind === "discard" && after.lastHand && after.lastHand !== before.lastHand) {
    const e = after.lastHand;
    handEnd = {
      winner: e.winner === null ? null : PLAYER_NAMES[e.winner],
      points: e.points,
      gin: e.gin,
      undercut: e.undercut,
      deadwood: e.deadwood,
      layoffs: e.layoffs.map(cardName),
      scores: after.scores,
      dead: e.knocker === null,
    };
  }
  const up = before.discard[before.discard.length - 1];
  const card = move.kind === "draw" ? (move.from === "discard" ? cardName(up) : null) : cardName(move.card);
  const makesMeld = move.kind === "draw" && move.from === "discard" && bestMelds(after.hands[seat]).melds.some((m) => m.includes(up));
  const rest = move.kind === "discard" ? before.hands[seat].filter((c) => c !== move.card) : [];
  return {
    ply: before.ply,
    player: seat,
    notation: moveNotation(before, move),
    ruleIds: moveRuleIds(before, move),
    legalMoveCount: search.options.length,
    candidates: [],
    winPct,
    p0WinPct: seat === 0 ? winPct : 100 - winPct,
    swing: winPct - prevMoverWinPct,
    reaction: null,
    keyMoment: false,
    hand: before.hand,
    draw: move.kind === "draw" ? move.from : null,
    card,
    makesMeld,
    knock: move.kind === "discard" && move.knock,
    gin: move.kind === "discard" && move.knock && deadwoodOf(rest) === 0,
    deadwood: mine.deadwood,
    nextDeadwood: next && next.deadwood !== mine.deadwood ? { notation: moveNotation(before, next.move), deadwood: next.deadwood } : null,
    stockLeft: before.stock.length - (move.kind === "draw" && move.from === "stock" ? 1 : 0),
    handEnd,
    scores: before.scores.slice(),
    ...insightFacts(before, move)
  };
}

export function explainMove(p: GinPacket): MoveText {
  const who = PLAYER_NAMES[p.player];
  const why: string[] = [];
  let what: string;
  if (p.draw === "stock") {
    what = `${who} draws from the stock.`;
    why.push("Each turn starts by taking either the top card of the stock (unseen) or the top card of the discard pile.");
  } else if (p.draw === "discard") {
    what = `${who} takes the ${p.card} from the discard pile${p.makesMeld ? ", which completes a meld" : ""}.`;
    why.push("Each turn starts by taking either the top card of the stock or the top card of the discard pile. A card taken from the pile may not be thrown straight back.");
  } else {
    what = p.gin ? `${who} discards the ${p.card} and goes gin: all ten cards are in melds.` : p.knock ? `${who} discards the ${p.card} and knocks with ${p.deadwood} in deadwood.` : `${who} discards the ${p.card}, leaving ${p.deadwood} in deadwood.`;
    why.push("Each turn ends with one card face up on the discard pile.");
    if (p.knock) why.push("A player may knock when their unmatched cards (deadwood) add up to 10 or less. Both hands are then shown and compared.");
  }
  if (p.handEnd) {
    const e = p.handEnd;
    if (e.dead) what += " The stock is down to two cards, so the hand is dead and nobody scores.";
    else {
      if (e.layoffs.length) what += ` The defender lays off ${list(e.layoffs)}.`;
      what += e.undercut ? ` Undercut: ${e.winner} has no more deadwood than the knocker and scores ${e.points} points.` : ` ${e.winner} scores ${e.points} points.`;
      why.push(e.gin ? "Going gin scores the opponent's deadwood plus a 25-point bonus, and the opponent may not lay off." : "The defender may lay off loose cards on the knocker's melds; the knocker scores the difference in deadwood.");
    }
  }
  if (p.legalMoveCount === 1) why.push(`This was ${who}'s only option.`);
  const smart = smartLines(p, PLAYER_NAMES);
  if (p.nextDeadwood && p.draw === null && !p.knock) smart.push(`${p.nextDeadwood.notation} would have left ${p.nextDeadwood.deadwood} in deadwood instead.`);
  return { what, insight: insightLine(p), why: why.join(" "), smart: smart.length ? smart.join(" ") : null };
}

export function checkTextAgainstPacket(text: string, p: GinPacket): string[] {
  const problems: string[] = [];
  const nums = new Set<string>([p.winPct, Math.abs(p.swing), ...(p.reaction ? [p.reaction.winPct, Math.abs(p.reaction.swing)] : []), p.handEnd?.points ?? 0, 25, 10].map(String));
  for (const n of text.match(/\b\d+(?=%| points?\b)/g) ?? []) if (!nums.has(n)) problems.push(`number ${n} is not in the facts`);
  const cards = new Set<string>([...(p.card ? [p.card] : []), ...(p.handEnd?.layoffs ?? []), ...(p.nextDeadwood ? (p.nextDeadwood.notation.match(/(10|[2-9AJQK])[♣♦♠♥]/g) ?? []) : [])]);
  for (const c of text.match(/(10|[2-9JQKA])[♣♦♠♥]/g) ?? []) if (!cards.has(c)) problems.push(`card ${c} is not in the facts`);
  return problems;
}

export function strategyTags(p: GinPacket): StrategyTag[] {
  const who = PLAYER_NAMES[p.player];
  const tags: StrategyTag[] = [];
  if (p.gin) tags.push({ id: "multi", label: "Gin", detail: "All ten cards are in melds: a 25-point bonus and no lay-offs." });
  else if (p.knock) tags.push({ id: "capture", label: "Knock", detail: `${who} ends the hand with ${p.deadwood} in deadwood.` });
  if (p.handEnd?.undercut) tags.push({ id: "risk", label: "Undercut", detail: "The defender had as little deadwood as the knocker, and scores instead." });
  if (p.handEnd && p.handEnd.layoffs.length) tags.push({ id: "safe", label: "Lay off", detail: `Cards added to the knocker's melds don't count as deadwood.` });
  if (p.draw === "discard") tags.push(p.makesMeld ? { id: "capture", label: "Take the discard", detail: "The upcard completes a meld." } : { id: "threat", label: "Take the discard", detail: "The upcard cuts deadwood, though it tells the opponent what you collect." });
  if (p.draw === "stock") tags.push({ id: "quiet", label: "Draw blind", detail: "The upcard doesn't help, and taking it would show your plans." });
  if (p.draw === null && !p.knock) tags.push(p.deadwood <= 10 ? { id: "threat", label: "Close to knocking", detail: `Deadwood is down to ${p.deadwood}.` } : { id: "safe", label: "Shed deadwood", detail: "Throws a card that fits no meld, keeping cards that might." });
  return tags;
}

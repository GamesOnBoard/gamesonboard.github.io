import type { SearchResult } from "../../bots/mcts";
import { measure, numWord, whyNotWith, type Fact, type WhyRules } from "../../core/why-not";
import { insightText } from "../../core/insight";
import { basePacketNumbers, checkNumbers, smartLines, type BasePacket, type MoveText, type StrategyTag } from "../../core/packet";
import {
  applyMove,
  cardName,
  fits,
  handValue,
  isEight,
  legalMoves,
  moveNotation,
  moveRuleIds,
  PLAYER_NAMES,
  suitOf,
  SUIT_NAMES,
  target,
  top,
  type EightsMove,
  type EightsState, gameResult
} from "./engine";

export interface EightsPacket extends BasePacket {
  kind: "play" | "draw" | "pass";
  card: string | null;
  eight: boolean;
  /** Suit named or followed after the move. */
  suit: string;
  /** The suit changed (an eight naming a new suit, or a rank match switching suit). */
  switched: boolean;
  /** The mover held a non-eight that fit, but played an eight anyway. */
  eightEarly: boolean;
  cardsLeft: number[];
  stockLeft: number;
  /** After this move the opponent holds nothing that fits (they must draw). */
  foeStuck: boolean;
  /** How many of the mover's remaining cards are in the suit now led. */
  suitHeld: number;
  handEnd: { winner: number | null; points: number; blocked: boolean; values: number[] } | null;
  scores: number[];
  /** What the move changed (see insightFacts). */
  insight?: EightsInsight;
}

export interface EightsInsight {
  /** Cards of the suit now to follow that are not yet on the discard pile (eights excluded). */
  suitUnseen: number;
}

const WHY_RULES: WhyRules<EightsState, EightsMove> = {
  turn: (s) => s.toMove,
  moves: legalMoves,
  apply: applyMove,
  result: gameResult,
  notation: (_s, m) => moveNotation(m),
  names: PLAYER_NAMES,
  repliesKnown: false,
};

/** Facts to compare moves by, from the mover's own hand: drawing instead of playing, and spending an eight. */
function moveFacts(before: EightsState, move: EightsMove): Fact[] {
  void before;
  if (move.kind === "draw") return [{ key: "draw", rank: 60, bad: "It would draw instead of playing a card." }];
  return [measure("eight", 50, move.kind === "play" && isEight(move.card) ? 1 : 0, "low", (_a, _p, pn) => `It would spend an eight, the wild card; ${pn} keeps it.`)];
}

/** Why the bot passed over `alt`: the first engine fact that tells it apart from the move played. */
export function whyNot(before: Parameters<typeof WHY_RULES.apply>[0], played: Parameters<typeof WHY_RULES.apply>[1], alt: string): string | null {
  return whyNotWith(WHY_RULES, before, played, alt, moveFacts);
}

/** Engine facts after a play: how many cards of the suit to follow have not been played yet. */
export function insightFacts(before: EightsState, move: EightsMove): { insight?: EightsInsight } {
  if (move.kind !== "play") return {};
  const after = applyMove(before, move);
  if (after.hand !== before.hand) return {};
  const played = after.pile.filter((c) => suitOf(c) === after.suit && !isEight(c)).length;
  return { insight: { suitUnseen: 12 - played } };
}

/** Layer 1b: a player close to going out, and a suit running dry. */
function insightLine(p: EightsPacket): string | null {
  const ins = p.insight;
  if (!ins || p.handEnd || p.kind !== "play") return null;
  const parts: string[] = [];
  p.cardsLeft.forEach((n, i) => {
    if (n > 0 && n <= 2) parts.push(`${PLAYER_NAMES[i]} is down to ${n === 1 ? "one card" : "two cards"}.`);
  });
  if (ins.suitUnseen <= 3) parts.push(`Only ${ins.suitUnseen === 0 ? "no" : ins.suitUnseen} ${p.suit} besides the eights ${ins.suitUnseen === 1 ? "is" : "are"} still unplayed.`.replace("Only no", "No"));
  return insightText(parts);
}

export function buildFactPacket(before: EightsState, move: EightsMove, search: SearchResult<EightsMove>, prevMoverWinPct: number): EightsPacket {
  const p = before.toMove;
  const foe = 1 - p;
  const key = moveNotation(move);
  const chosen = search.candidates.find((c) => moveNotation(c.move) === key);
  const winPct = Math.round((chosen ? chosen.winRate : prevMoverWinPct / 100) * 100);
  const after = applyMove(before, move);
  const ended = after.hand !== before.hand || (after.lastHand !== before.lastHand && after.lastHand?.hand === before.hand);
  const legal = legalMoves(before);
  const card = move.kind === "play" ? move.card : -1;
  const handAfter = move.kind === "play" ? before.hands[p].filter((c) => c !== card) : before.hands[p];
  const plain = legal.some((m) => m.kind === "play" && !isEight(m.card));
  return {
    ply: before.ply,
    player: p,
    notation: key,
    ruleIds: moveRuleIds(before, move),
    legalMoveCount: legal.length,
    candidates: search.candidates.slice(0, 3).map((c) => ({ notation: moveNotation(c.move), winRate: Math.round(c.winRate * 100), visits: c.visits })),
    winPct,
    p0WinPct: p === 0 ? winPct : 100 - winPct,
    swing: winPct - prevMoverWinPct,
    reaction: null,
    keyMoment: false,
    kind: move.kind,
    card: card >= 0 ? cardName(card) : null,
    eight: card >= 0 && isEight(card),
    suit: SUIT_NAMES[move.kind === "play" ? move.suit : before.suit],
    switched: move.kind === "play" && move.suit !== before.suit,
    eightEarly: card >= 0 && isEight(card) && plain,
    cardsLeft: ended ? [before.hands[0].length, before.hands[1].length].map((n, i) => (i === p && move.kind === "play" ? n - 1 : n)) : after.hands.map((h) => h.length),
    stockLeft: ended ? before.stock.length : after.stock.length,
    foeStuck: !ended && move.kind === "play" && !after.hands[foe].some((c) => fits(after, c)),
    suitHeld: move.kind === "play" ? handAfter.filter((c) => !isEight(c) && suitOf(c) === move.suit).length : 0,
    handEnd: ended && after.lastHand ? { ...after.lastHand } : null,
    scores: after.scores.slice(),
    ...insightFacts(before, move)
  };
}

export function explainMove(p: EightsPacket): MoveText {
  const who = PLAYER_NAMES[p.player];
  const foe = PLAYER_NAMES[1 - p.player];
  let what: string;
  if (p.kind === "draw") what = `${who} has nothing that fits and draws a card.`;
  else if (p.kind === "pass") what = `${who} still cannot play and passes.`;
  else if (p.eight) what = `${who} plays the ${p.card} and names ${p.suit}.`;
  else what = `${who} plays the ${p.card}.`;
  if (p.handEnd) {
    const h = p.handEnd;
    if (h.winner === null) what += " Nobody can play, and the hands are worth the same, so nobody scores.";
    else if (h.blocked) what += ` Nobody can play. ${PLAYER_NAMES[h.winner]}'s hand is worth less and scores the difference, ${h.points} points.`;
    else what += ` That was ${who}'s last card: ${who} scores ${h.points} points for the cards left in ${foe}'s hand.`;
    what += ` The score is ${p.scores[0]} to ${p.scores[1]}.`;
  }
  const why: string[] = [];
  if (p.kind === "draw") why.push("A player who cannot match the suit or rank of the top card, and has no eight, must draw.");
  else if (p.kind === "pass") why.push("With nothing playable and no more drawing allowed, the turn passes.");
  else if (p.eight) why.push("Eights are wild: they can be played on anything, and the player names the suit to follow.");
  else why.push("A card can be played if it matches the suit or the rank of the top card.");
  const smart = smartLines(p, PLAYER_NAMES);
  if (p.foeStuck && !p.handEnd) smart.push(`${foe} has nothing that fits and will have to draw.`);
  return { what, insight: insightLine(p), why: why.join(" "), smart: smart.length ? smart.join(" ") : null };
}

export function checkTextAgainstPacket(text: string, p: EightsPacket): string[] {
  return checkNumbers(text, [...basePacketNumbers(p), ...(p.handEnd ? [p.handEnd.points] : [])]);
}

export function strategyTags(p: EightsPacket): StrategyTag[] {
  const who = PLAYER_NAMES[p.player];
  const foe = PLAYER_NAMES[1 - p.player];
  if (p.handEnd) return [{ id: "capture", label: p.handEnd.blocked ? "Blocked" : "Out", detail: p.handEnd.winner === null ? "No score." : `${PLAYER_NAMES[p.handEnd.winner]} scores ${p.handEnd.points}.` }];
  if (p.kind === "draw") return [{ id: "risk", label: "Draw", detail: "Every card drawn is one more to get rid of, and points against you if the hand ends." }];
  if (p.kind === "pass") return [{ id: "risk", label: "Pass", detail: `${foe} plays again.` }];
  const tags: StrategyTag[] = [];
  if (p.legalMoveCount === 1) tags.push({ id: "only", label: "Only move", detail: "No other card fits." });
  if (p.foeStuck) tags.push({ id: "multi", label: "Shut out", detail: `${foe} holds nothing that fits.` });
  if (p.eight && p.eightEarly) tags.push({ id: "risk", label: "Early eight", detail: "An eight is the most flexible card in the deck and costs 50 if caught in hand; most players save it." });
  else if (p.eight) tags.push({ id: "king", label: "Wild eight", detail: `${who} names ${p.suit}, holding ${p.suitHeld} more of that suit.` });
  else if (p.switched) tags.push({ id: "threat", label: "Change suit", detail: `A rank match moves play to ${p.suit}, where ${who} holds ${p.suitHeld} more.` });
  if (tags.length === 0 || (tags.length === 1 && tags[0].id === "only")) tags.push({ id: "quiet", label: "Follow suit", detail: `${who} keeps to ${p.suit} and holds ${p.suitHeld} more of it.` });
  return tags;
}

export { top, handValue, target };

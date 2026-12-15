import type { SearchResult } from "../../bots/mcts";
import { measure, numWord, whyNotWith, type Fact, type WhyRules } from "../../core/why-not";
import { insightText, count } from "../../core/insight";
import { list, smartLines, type BasePacket, type MoveText, type StrategyTag } from "../../core/packet";
import type { HeartsCandidate } from "./bot";
import {
  applyMove,
  cardName,
  cardPoints,
  DIR_NAMES,
  firstTrick,
  isPenalty,
  JD,
  legalCards,
  moveNotation,
  moveRuleIds,
  passDir,
  passTarget,
  PLAYER_NAMES,
  QS,
  SUIT_NAMES,
  suitOf,
  trickWinner,
  type HeartsMove,
  type HeartsState, legalMoves, gameResult
} from "./engine";

export interface HeartsPacket extends BasePacket {
  hand: number;
  pass: { cards: string[]; to: string; dir: string } | null;
  card: string | null;
  lead: boolean;
  /** Suit led to this trick (name), when following or discarding. */
  ledSuit: string | null;
  followed: boolean;
  /** Played a different suit because the seat had none of the led suit. */
  discard: boolean;
  /** This card is currently winning the trick. */
  winning: boolean;
  /** Played below the card currently winning, while holding higher cards of the suit. */
  ducked: boolean;
  queen: boolean;
  /** First heart of the hand. */
  breaksHearts: boolean;
  /** Set when this card completes the trick. */
  trick: { winner: string; points: number; cards: string[] } | null;
  /** Set when this card ends the hand. */
  handEnd: { points: number[]; moon: string | null; scores: number[] } | null;
  /** Mover's expected points for the rest of this hand, for the chosen card and the next best. */
  expected: number | null;
  nextExpected: { card: string; points: number } | null;
  scores: number[];
  /** What the move changed (see insightFacts). */
  insight?: HeartsInsight;
}

export interface HeartsInsight {
  /** Penalty points each seat has taken so far this hand, after a trick ends mid-hand. */
  taken: number[];
  /** The Q♠ has not been taken yet. */
  queenOut: boolean;
}

const WHY_RULES: WhyRules<HeartsState, HeartsMove> = {
  turn: (s) => s.toMove,
  moves: legalMoves,
  apply: applyMove,
  result: gameResult,
  notation: (s, m) => (m.kind === "play" ? cardName(m.card) : moveNotation(s, m)),
  names: PLAYER_NAMES,
  repliesKnown: false,
};

/** Facts to compare plays by, for the last card of a trick only (every card in it is then known): penalty points taken. */
function moveFacts(before: HeartsState, move: HeartsMove): Fact[] {
  if (move.kind !== "play" || before.trick.length !== 3) return [];
  const trick = [...before.trick, { seat: before.toMove, card: move.card }];
  // The J♦ variant takes 10 points off; those tricks are left out rather than compared in negative points.
  if (before.options.jackDiamonds && trick.some((t) => t.card === JD)) return [];
  const pts = trickWinner(trick) === before.toMove ? trick.reduce((a, t) => a + cardPoints(t.card), 0) : 0;
  return [measure("takes", 60, pts, "low", (a, p, pn) => `It would win the trick and take ${count(a, "point", "points")}${p === 0 ? `; ${pn} takes none` : `, against ${numWord(p)} for ${pn}`}.`)];
}

/** Why the bot passed over `alt`: the first engine fact that tells it apart from the move played. */
export function whyNot(before: Parameters<typeof WHY_RULES.apply>[0], played: Parameters<typeof WHY_RULES.apply>[1], alt: string): string | null {
  return whyNotWith(WHY_RULES, before, played, alt, moveFacts);
}

/** Engine facts after a trick ends mid-hand: points taken so far, and whether the Q♠ is still out. */
export function insightFacts(before: HeartsState, move: HeartsMove): { insight?: HeartsInsight } {
  if (move.kind !== "play" || before.trick.length !== 3) return {};
  const after = applyMove(before, move);
  if (after.hand !== before.hand || after.toMove < 0) return {};
  const taken = after.taken.map((cs) => cs.reduce((a, c) => a + cardPoints(c), 0));
  return { insight: { taken, queenOut: !after.taken.some((cs) => cs.includes(QS)) } };
}

/** Layer 1b: the hand's points so far after a scoring trick, and a moon in the making. */
function insightLine(p: HeartsPacket): string | null {
  const ins = p.insight;
  if (!ins || !p.trick || !p.trick.points) return null;
  const parts: string[] = [];
  const total = ins.taken.reduce((a, b) => a + b, 0);
  const out = 26 - total;
  parts.push(`Points this hand so far: ${PLAYER_NAMES.map((n, i) => `${n} ${ins.taken[i]}`).join(", ")}; ${out} still to come${ins.queenOut ? ", the Q♠ among them" : ""}.`);
  const holders = ins.taken.map((x, i) => (x > 0 ? i : -1)).filter((i) => i >= 0);
  if (holders.length === 1 && total >= 10 && out > 0) parts.push(`${PLAYER_NAMES[holders[0]]} has every point so far; taking all the rest would shoot the moon.`);
  return insightText(parts);
}

const T = 9;
/** Rough win chances from scores plus the points each seat expects this hand. Guess, to tune. */
export function chances(scores: number[], expected: number[], target: number): number[] {
  const proj = scores.map((x, i) => x + expected[i]);
  const spread = Math.max(4, (target - Math.max(...proj)) / 2.5);
  const w = proj.map((x) => Math.exp(-x / Math.max(T, spread)));
  const sum = w.reduce((a, b) => a + b, 0);
  return w.map((x) => Math.round((100 * x) / sum));
}

export function buildFactPacket(
  before: HeartsState,
  move: HeartsMove,
  search: SearchResult<HeartsMove> & { expected: HeartsCandidate[] },
  prevMoverWinPct: number,
): HeartsPacket {
  const seat = before.toMove;
  const after = applyMove(before, move);
  const base = {
    ply: before.ply,
    player: seat,
    notation: moveNotation(before, move),
    ruleIds: moveRuleIds(before, move),
    hand: before.hand,
    reaction: null,
    keyMoment: false,
    scores: before.scores.slice(),
  };
  if (move.kind === "pass") {
    const winPcts = chances(before.scores, [6.5, 6.5, 6.5, 6.5], before.options.target);
    return {
      ...base,
      legalMoveCount: 2,
      candidates: [],
      winPct: winPcts[seat],
      p0WinPct: winPcts[0],
      winPcts,
      swing: 0,
      pass: { cards: move.cards.map(cardName), to: PLAYER_NAMES[passTarget(seat, before.hand)], dir: DIR_NAMES[passDir(before.hand)] },
      card: null,
      lead: false,
      ledSuit: null,
      followed: false,
      discard: false,
      winning: false,
      ducked: false,
      queen: false,
      breaksHearts: false,
      trick: null,
      handEnd: null,
      expected: null,
      nextExpected: null,
    };
  }
  const card = move.card;
  const legal = legalCards(before);
  const ex = search.expected;
  const mine = ex.find((x) => x.move.kind === "play" && x.move.card === card)!;
  const winPcts = chances(before.scores, mine.expected, before.options.target);
  const next = ex.find((x) => x.move.kind === "play" && x.move.card !== card);
  const lead = before.trick.length === 0;
  const led = lead ? suitOf(card) : suitOf(before.trick[0].card);
  const trickNow = [...before.trick, { seat, card }];
  const winning = trickWinner(trickNow) === seat;
  const highBefore = lead ? -1 : before.trick.filter((t) => suitOf(t.card) === led).reduce((a, t) => Math.max(a, t.card), -1);
  const ducked = !lead && suitOf(card) === led && card < highBefore && legal.some((c) => c > highBefore);
  const winPct = winPcts[seat];
  let trick: HeartsPacket["trick"] = null;
  let handEnd: HeartsPacket["handEnd"] = null;
  if (trickNow.length === 4) {
    const w = trickWinner(trickNow);
    trick = { winner: PLAYER_NAMES[w], points: trickNow.reduce((a, t) => a + cardPoints(t.card), 0), cards: trickNow.map((t) => cardName(t.card)) };
    if (before.hands[seat].length === 1) {
      const lh = after.lastHand!;
      handEnd = { points: lh.points, moon: lh.moon >= 0 ? PLAYER_NAMES[lh.moon] : null, scores: after.scores };
    }
  }
  return {
    ...base,
    legalMoveCount: legal.length,
    candidates: ex.slice(0, 3).map((x) => ({
      notation: cardName((x.move as { card: number }).card),
      winRate: chances(before.scores, x.expected, before.options.target)[seat],
      visits: search.candidates[0]?.visits ?? 0,
    })),
    winPct,
    p0WinPct: winPcts[0],
    winPcts,
    swing: winPct - prevMoverWinPct,
    pass: null,
    card: cardName(card),
    lead,
    ledSuit: lead ? null : SUIT_NAMES[led],
    followed: !lead && suitOf(card) === led,
    discard: !lead && suitOf(card) !== led,
    winning,
    ducked,
    queen: card === QS,
    breaksHearts: suitOf(card) === 3 && !before.heartsBroken,
    trick,
    handEnd,
    expected: legal.length > 1 ? Math.round(mine.expected[seat]) : null,
    nextExpected: legal.length > 1 && next ? { card: cardName((next.move as { card: number }).card), points: Math.round(next.expected[seat]) } : null,
    ...insightFacts(before, move)
  };
}

const pts = (k: number) => (k === 1 ? "1 point" : `${k} points`);

export function explainMove(p: HeartsPacket): MoveText {
  const who = PLAYER_NAMES[p.player];
  if (p.pass) {
    return {
      what: `${who} passes ${list(p.pass.cards)} to ${p.pass.to}.`,
      why: `Before this hand, everyone passes three cards ${p.pass.dir === "across" ? "across the table" : `to the ${p.pass.dir}`}.`,
      smart: null,
    };
  }
  let what: string;
  if (p.lead) what = `${who} leads the ${p.card}.`;
  else if (p.followed) what = `${who} follows with the ${p.card}.`;
  else what = `${who} has no ${p.ledSuit} and throws the ${p.card}.`;
  if (p.trick) what += ` ${p.trick.winner} wins the trick${p.trick.points ? ` and takes ${pts(p.trick.points)}` : ", which holds no points"}.`;
  if (p.handEnd) {
    what += p.handEnd.moon
      ? ` ${p.handEnd.moon} took every penalty card and shot the moon: everyone else gets 26 points.`
      : ` The hand is over: ${PLAYER_NAMES.map((n, i) => `${n} ${p.handEnd!.points[i]}`).join(", ")}.`;
  }
  const why: string[] = [];
  if (p.lead && p.ruleIds.includes("first")) why.push("Whoever holds the 2♣ must lead it to the first trick.");
  else if (p.lead) why.push("The winner of the last trick leads any card, but hearts cannot be led until one has been played.");
  else if (p.followed) why.push(`Players must follow the suit led (${p.ledSuit}) if they can.`);
  else why.push(`A player with no card of the suit led may play anything${p.ruleIds.includes("first") ? ", except point cards on the very first trick" : ""}.`);
  if (p.trick) why.push("The highest card of the suit led wins the trick, and its winner takes any hearts (1 point each) and the Q♠ (13).");
  if (p.legalMoveCount === 1) why.push(`This was ${who}'s only legal card.`);
  const smart = smartLines(p, PLAYER_NAMES, false, false);
  if (p.expected !== null && p.nextExpected && p.nextExpected.points !== p.expected) {
    smart.push(`${who}'s bot expects to take about ${pts(p.expected)} for the rest of this hand with this card, against ${pts(p.nextExpected.points)} with the ${p.nextExpected.card}.`);
  }
  return { what, insight: insightLine(p), why: why.join(" "), smart: smart.length ? smart.join(" ") : null };
}

export function checkTextAgainstPacket(text: string, p: HeartsPacket): string[] {
  const problems: string[] = [];
  const nums = new Set<string>(
    [
      p.winPct,
      Math.abs(p.swing),
      ...(p.reaction ? [p.reaction.winPct, Math.abs(p.reaction.swing)] : []),
      ...p.candidates.map((c) => c.winRate),
      p.trick?.points ?? 0,
      ...(p.handEnd?.points ?? []),
      p.expected ?? 0,
      p.nextExpected?.points ?? 0,
      26,
      13,
      1,
    ].map((x) => String(Math.abs(x))),
  );
  for (const n of text.match(/\b\d+(?=%| points?\b)/g) ?? []) if (!nums.has(n)) problems.push(`number ${n} is not in the facts`);
  const cards = new Set<string>([...(p.card ? [p.card] : []), ...(p.pass?.cards ?? []), ...(p.trick?.cards ?? []), ...p.candidates.map((c) => c.notation), ...(p.nextExpected ? [p.nextExpected.card] : []), "2♣", "Q♠"]);
  for (const c of text.match(/(10|[2-9JQKA])[♣♦♠♥]/g) ?? []) if (!cards.has(c)) problems.push(`card ${c} is not in the facts`);
  return problems;
}

export function strategyTags(p: HeartsPacket): StrategyTag[] {
  const who = PLAYER_NAMES[p.player];
  if (p.pass) {
    return [{ id: "safe", label: "Pass", detail: `Gets rid of ${list(p.pass.cards)}. High spades and hearts are the usual trouble; emptying a short suit lets you throw point cards later.` }];
  }
  const tags: StrategyTag[] = [];
  if (p.legalMoveCount === 1) tags.push({ id: "only", label: "Only card", detail: "Every other card was against the rules." });
  if (p.queen && p.discard) tags.push({ id: "capture", label: "Dump the queen", detail: `${who} gets rid of the Q♠ on someone else's trick.` });
  else if (p.discard && p.card?.endsWith("♥")) tags.push({ id: "capture", label: "Throw a heart", detail: "With no card of the suit led, a heart costs the trick's winner a point." });
  if (p.queen && p.followed && !p.winning) tags.push({ id: "capture", label: "Queen escapes", detail: `${who} plays the Q♠ under a higher spade, so the trick's winner takes the 13 points.` });
  if (p.ducked) tags.push({ id: "safe", label: "Duck", detail: `Plays under the winning card on purpose, so ${who} does not take the trick.` });
  if (p.breaksHearts) tags.push({ id: "king", label: "Hearts broken", detail: "The first heart of the hand. From now on hearts may be led." });
  if (p.trick && p.trick.winner === who && p.trick.points > 0) tags.push({ id: "risk", label: "Takes points", detail: `${who} wins a trick worth ${pts(p.trick.points)}.` });
  if (p.trick && p.trick.winner === who && p.trick.points === 0) tags.push({ id: "threat", label: "Clean trick", detail: `${who} wins the trick but it holds no points, and now leads.` });
  if (p.lead && !p.trick && tags.length === 0) tags.push({ id: "quiet", label: "Lead low", detail: "A low lead is likely to be beaten by someone else, who then takes whatever is thrown on it." });
  if (p.handEnd?.moon) tags.push({ id: "multi", label: "Shot the moon", detail: `${p.handEnd.moon} took all 26 points, so everyone else scores them instead.` });
  if (tags.length === 0) tags.push({ id: "quiet", label: p.winning ? "High card" : "Play under", detail: p.winning ? "This card is winning the trick so far." : "Another card is winning the trick so far." });
  return tags;
}

export { isPenalty, JD, firstTrick };

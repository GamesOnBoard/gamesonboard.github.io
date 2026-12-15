import { insightText, possessive } from "../../core/insight";
import { measure, numWord, whyNotWith, type Fact, type WhyRules } from "../../core/why-not";
import type { SearchResult } from "../../bots/mcts";
import { smartLines, type BasePacket, type MoveText, type StrategyTag } from "../../core/packet";
import { handCount, type SpadesCandidate } from "./bot";
import {
  applyMove,
  cardName,
  legalCards,
  moveNotation,
  moveRuleIds,
  partnerOf,
  PLAYER_NAMES,
  SPADE,
  SUIT_NAMES,
  suitOf,
  target,
  TEAM_NAMES,
  teamOf,
  trickWinner,
  type SpadesMove,
  type SpadesState, legalMoves, gameResult
} from "./engine";

export interface SpadesPacket extends BasePacket {
  hand: number;
  bid: number | null;
  /** Tricks the bidder's hand counts to, rounded. */
  count: number | null;
  card: string | null;
  lead: boolean;
  ledSuit: string | null;
  followed: boolean;
  trumped: boolean;
  /** Threw a non-spade because it had none of the led suit and did not trump. */
  sluff: boolean;
  winning: boolean;
  /** Played low because the partner was already winning. */
  partnerWinning: boolean;
  breaksSpades: boolean;
  nil: boolean;
  trick: { winner: string; cards: string[]; won: number; bid: number } | null;
  handEnd: { points: number[]; made: Array<boolean | null>; nils: Array<boolean | null>; overtricks: number[]; bagPenalty: boolean[]; scores: number[] } | null;
  /** Team's expected net points for the rest of the hand with this card and the next best. */
  expected: number | null;
  nextExpected: { card: string; points: number } | null;
  scores: number[];
  /** What the move changed (see insightFacts). */
  insight?: SpadesInsight;
}

export interface SpadesInsight {
  /** After a trick ends mid-hand: tricks won and bid per team, and tricks still to play. */
  teams: Array<{ won: number; bid: number }>;
  tricksLeft: number;
  /** Nil bidders who have now taken a trick. */
  nilsBroken: number[];
}

const WHY_RULES: WhyRules<SpadesState, SpadesMove> = {
  turn: (s) => s.toMove,
  moves: legalMoves,
  apply: applyMove,
  result: gameResult,
  notation: (_s, m) => (m.kind === "play" ? cardName(m.card) : moveNotation(m)),
  names: PLAYER_NAMES,
  repliesKnown: false,
};

/** Facts to compare plays by, for the last card of a trick only: a nil broken, or a trick the team still needs given away. */
function moveFacts(before: SpadesState, move: SpadesMove): Fact[] {
  if (move.kind !== "play" || before.trick.length !== 3) return [];
  const seat = before.toMove;
  const w = trickWinner([...before.trick, { seat, card: move.card }]);
  const facts: Fact[] = [];
  if (before.bids[seat] === 0 && before.won[seat] === 0 && w === seat) facts.push({ key: "nil", rank: 80, bad: `It would win the trick and break ${possessive(PLAYER_NAMES[seat])} nil bid.` });
  const t = teamOf(seat);
  const need = (before.bids[t] ?? 0) + (before.bids[t + 2] ?? 0) - (before.won[t] + before.won[t + 2]);
  if (need > 0 && teamOf(w) === t && before.bids[w] !== 0) facts.push({ key: "trick", rank: 60, miss: `It would lose the trick; ${cardName(move.card)} wins it, and ${TEAM_NAMES[t]} still need ${numWord(need)} for their contract.` });
  return facts;
}

/** Why the bot passed over `alt`: the first engine fact that tells it apart from the move played. */
export function whyNot(before: Parameters<typeof WHY_RULES.apply>[0], played: Parameters<typeof WHY_RULES.apply>[1], alt: string): string | null {
  return whyNotWith(WHY_RULES, before, played, alt, moveFacts);
}

/** Engine facts after a trick ends mid-hand: both teams against their bids, and broken nils. */
export function insightFacts(before: SpadesState, move: SpadesMove): { insight?: SpadesInsight } {
  if (move.kind !== "play" || before.trick.length !== 3 || before.hands[before.toMove].length === 1) return {};
  const trickNow = [...before.trick, { seat: before.toMove, card: move.card }];
  const w = trickWinner(trickNow);
  const won = before.won.map((x, i) => (i === w ? x + 1 : x));
  const teams = [0, 1].map((t) => ({ won: won[t] + won[t + 2], bid: (before.bids[t] ?? 0) + (before.bids[t + 2] ?? 0) }));
  const nilsBroken = before.bids[w] === 0 && before.won[w] === 0 ? [w] : [];
  return { insight: { teams, tricksLeft: 13 - (before.tricks.length + 1), nilsBroken } };
}

/** Layer 1b: the other team's contract, and contracts that can no longer be made. */
function insightLine(p: SpadesPacket): string | null {
  const ins = p.insight;
  if (!ins || !p.trick) return null;
  const parts: string[] = [];
  for (const q of ins.nilsBroken) parts.push(`${PLAYER_NAMES[q]}'s nil has failed.`);
  const winTeam = p.trick.winner === "South" || p.trick.winner === "North" ? 0 : 1;
  const other = 1 - winTeam;
  const t = ins.teams[other];
  if (t.bid > 0) {
    const need = t.bid - t.won;
    if (need > ins.tricksLeft) parts.push(`${TEAM_NAMES[other]} can no longer make their bid of ${t.bid}: they need ${need} of the ${ins.tricksLeft} tricks left.`);
    else if (need > 0) parts.push(`${TEAM_NAMES[other]} have ${t.won} of their ${t.bid}, with ${ins.tricksLeft} tricks left to play.`);
  }
  const mine = ins.teams[winTeam];
  if (mine.bid > 0 && mine.won === mine.bid) parts.push(`${TEAM_NAMES[winTeam]} have made their bid; any further trick is an overtrick, a bag.`);
  return insightText(parts);
}

/** Rough match chance from team scores plus the expected net this hand. Guess, to tune. */
export function chances(scores: number[], net: number, goal: number): number[] {
  const diff = scores[0] - scores[1] + net;
  const left = Math.max(60, goal - Math.max(...scores));
  const p = 1 / (1 + Math.exp(-diff / (left / 2.2)));
  const a = Math.round(50 * p);
  const b = 50 - a;
  return [a, b, a, b];
}

export function buildFactPacket(before: SpadesState, move: SpadesMove, search: SearchResult<SpadesMove> & { expected: SpadesCandidate[] }, prevMoverWinPct: number): SpadesPacket {
  const seat = before.toMove;
  const team = teamOf(seat);
  const after = applyMove(before, move);
  const goal = target(before.options);
  const base = {
    ply: before.ply,
    player: seat,
    notation: moveNotation(move),
    ruleIds: moveRuleIds(before, move),
    hand: before.hand,
    reaction: null,
    keyMoment: false,
    scores: before.scores.slice(),
    nil: before.bids[seat] === 0 || (move.kind === "bid" && move.n === 0),
  };
  // winPcts split each team's chance between its two seats (they sum to 100); winPct is the mover's team chance.
  const asPct = (c: number[]) => c;
  if (move.kind === "bid") {
    const winPcts = asPct(chances(before.scores, 0, goal));
    return {
      ...base, legalMoveCount: 14, candidates: [], winPct: 2 * winPcts[seat], p0WinPct: 2 * winPcts[0], winPcts, swing: 0,
      bid: move.n, count: Math.round(handCount(before.hands[seat])),
      card: null, lead: false, ledSuit: null, followed: false, trumped: false, sluff: false, winning: false, partnerWinning: false, breaksSpades: false,
      trick: null, handEnd: null, expected: null, nextExpected: null,
    };
  }
  const card = move.card;
  const legal = legalCards(before);
  const ex = search.expected;
  const net = (e: number[]) => e[0] - e[1];
  const mine = ex.find((x) => x.move.kind === "play" && x.move.card === card)!;
  const next = ex.find((x) => x.move.kind === "play" && x.move.card !== card);
  const winPcts = asPct(chances(before.scores, net(mine.expected), goal));
  const lead = before.trick.length === 0;
  const led = lead ? suitOf(card) : suitOf(before.trick[0].card);
  const trickNow = [...before.trick, { seat, card }];
  const winning = trickWinner(trickNow) === seat;
  const prevWinner = lead ? -1 : trickWinner(before.trick);
  let trick: SpadesPacket["trick"] = null;
  let handEnd: SpadesPacket["handEnd"] = null;
  if (trickNow.length === 4) {
    const w = trickWinner(trickNow);
    const won = before.won[w] + before.won[partnerOf(w)] + 1;
    const bid = (before.bids[w] ?? 0) + (before.bids[partnerOf(w)] ?? 0);
    trick = { winner: PLAYER_NAMES[w], cards: trickNow.map((t) => cardName(t.card)), won, bid };
    if (before.hands[seat].length === 1) {
      const lh = after.lastHand!;
      handEnd = { ...lh, scores: after.scores };
    }
  }
  const teamNet = (e: number[]) => Math.round(team === 0 ? net(e) : -net(e));
  return {
    ...base,
    legalMoveCount: legal.length,
    candidates: ex.slice(0, 3).map((x) => ({ notation: cardName((x.move as { card: number }).card), winRate: 2 * chances(before.scores, net(x.expected), goal)[seat], visits: search.candidates[0]?.visits ?? 0 })),
    winPct: 2 * winPcts[seat],
    p0WinPct: 2 * winPcts[0],
    winPcts,
    swing: 2 * winPcts[seat] - prevMoverWinPct,
    bid: null,
    count: null,
    card: cardName(card),
    lead,
    ledSuit: lead ? null : SUIT_NAMES[led],
    followed: !lead && suitOf(card) === led,
    trumped: !lead && suitOf(card) !== led && suitOf(card) === SPADE,
    sluff: !lead && suitOf(card) !== led && suitOf(card) !== SPADE,
    winning,
    partnerWinning: !lead && prevWinner === partnerOf(seat) && !winning,
    breaksSpades: suitOf(card) === SPADE && !before.spadesBroken,
    trick,
    handEnd,
    expected: legal.length > 1 ? teamNet(mine.expected) : null,
    nextExpected: legal.length > 1 && next ? { card: cardName((next.move as { card: number }).card), points: teamNet(next.expected) } : null,
    ...insightFacts(before, move)
  };
}

const tricksWord = (n: number) => (n === 1 ? "1 trick" : `${n} tricks`);
const signed = (n: number) => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`);

export function explainMove(p: SpadesPacket): MoveText {
  const who = PLAYER_NAMES[p.player];
  if (p.bid !== null) {
    return {
      what: p.bid === 0 ? `${who} bids nil: no tricks at all this hand.` : `${who} bids ${tricksWord(p.bid)}.`,
      why: "Each player bids how many tricks they expect to take. Partners add their bids together into one team contract.",
      smart: p.bid === 0 ? null : `${who}'s hand counts to about ${tricksWord(p.count ?? 0)} by the usual rule of thumb: aces, protected kings, high spades and extra spade length.`,
    };
  }
  let what: string;
  if (p.lead) what = `${who} leads the ${p.card}.`;
  else if (p.followed) what = `${who} follows with the ${p.card}.`;
  else if (p.trumped) what = `${who} has no ${p.ledSuit} and trumps with the ${p.card}.`;
  else what = `${who} has no ${p.ledSuit} and throws the ${p.card}.`;
  if (p.trick) what += ` ${p.trick.winner} wins the trick; ${p.trick.winner === "South" || p.trick.winner === "North" ? TEAM_NAMES[0] : TEAM_NAMES[1]} now have ${tricksWord(p.trick.won)} toward a bid of ${p.trick.bid}.`;
  if (p.handEnd) what += ` The hand is over: ${TEAM_NAMES[0]} ${signed(p.handEnd.points[0])}, ${TEAM_NAMES[1]} ${signed(p.handEnd.points[1])}.`;
  const why: string[] = [];
  if (p.lead) why.push("The winner of the last trick leads any card, but spades cannot be led until a spade has been played, unless the leader holds nothing else.");
  else if (p.followed) why.push(`Players must follow the suit led (${p.ledSuit}) if they can.`);
  else why.push("A player with no card of the suit led may play any card. Spades are trump: any spade beats every card of the other suits.");
  if (p.trick) why.push("The highest spade wins the trick; with no spades, the highest card of the suit led wins.");
  if (p.handEnd) why.push("A team that makes its bid scores 10 a trick bid plus 1 for each extra trick; a team that falls short loses 10 a trick bid.");
  if (p.legalMoveCount === 1) why.push(`This was ${who}'s only legal card.`);
  const smart = smartLines(p, PLAYER_NAMES, false, false);
  if (p.expected !== null && p.nextExpected && p.nextExpected.points !== p.expected) smart.push(`${who}'s bot expects its team to net about ${p.expected} points for the rest of this hand with this card, against ${p.nextExpected.points} with the ${p.nextExpected.card}.`);
  return { what, insight: insightLine(p), why: why.join(" "), smart: smart.length ? smart.join(" ") : null };
}

export function checkTextAgainstPacket(text: string, p: SpadesPacket): string[] {
  const problems: string[] = [];
  const nums = new Set<string>(
    [p.winPct, Math.abs(p.swing), ...(p.reaction ? [p.reaction.winPct, Math.abs(p.reaction.swing)] : []), ...p.candidates.map((c) => c.winRate), p.expected ?? 0, p.nextExpected?.points ?? 0, ...(p.handEnd?.points ?? []), 10, 1].map((x) => String(Math.abs(x))),
  );
  for (const n of text.match(/\b\d+(?=%| points?\b)/g) ?? []) if (!nums.has(n)) problems.push(`number ${n} is not in the facts`);
  const cards = new Set<string>([...(p.card ? [p.card] : []), ...(p.trick?.cards ?? []), ...p.candidates.map((c) => c.notation), ...(p.nextExpected ? [p.nextExpected.card] : [])]);
  for (const c of text.match(/(10|[2-9JQKA])[♣♦♠♥]/g) ?? []) if (!cards.has(c)) problems.push(`card ${c} is not in the facts`);
  return problems;
}

export function strategyTags(p: SpadesPacket): StrategyTag[] {
  const who = PLAYER_NAMES[p.player];
  if (p.bid !== null) {
    if (p.bid === 0) return [{ id: "risk", label: "Nil bid", detail: `${who} must not win a single trick: 100 points if it works, minus 100 if not.` }];
    return [{ id: "safe", label: "Count your tricks", detail: `${who}'s hand counts to about ${tricksWord(p.count ?? 0)}.` }];
  }
  const tags: StrategyTag[] = [];
  if (p.legalMoveCount === 1) tags.push({ id: "only", label: "Only card", detail: "Every other card was against the rules." });
  if (p.trumped) tags.push({ id: "capture", label: "Trump", detail: `${who} is out of ${p.ledSuit} and cuts in with a spade.` });
  if (p.breaksSpades) tags.push({ id: "king", label: "Spades broken", detail: "The first spade of the hand. From now on spades may be led." });
  if (p.partnerWinning) tags.push({ id: "safe", label: "Partner's trick", detail: `${PLAYER_NAMES[partnerOf(p.player)]} is already winning, so ${who} saves a high card.` });
  if (p.nil && !p.winning) tags.push({ id: "safe", label: "Duck for nil", detail: `${who} bid nil and stays under the winning card.` });
  if (p.handEnd) {
    const t = p.player % 2;
    if (p.handEnd.made[1 - t] === false) tags.push({ id: "multi", label: "Set", detail: `${TEAM_NAMES[1 - t]} fell short of their bid.` });
    if (p.handEnd.bagPenalty.some(Boolean)) tags.push({ id: "risk", label: "Bags", detail: "Ten overtricks piled up and cost a team 100 points." });
  }
  if (p.trick && p.trick.winner === who) tags.push({ id: "threat", label: "Win the trick", detail: `${who} takes the trick and leads next.` });
  if (p.lead && tags.length === 0) tags.push({ id: "quiet", label: p.card?.startsWith("A") ? "Cash an ace" : "Lead", detail: p.card?.startsWith("A") ? "Take a sure trick before the suit runs out and someone can trump it." : "A lead that keeps the high cards back for later." });
  if (tags.length === 0) tags.push({ id: "quiet", label: p.winning ? "High card" : "Play under", detail: p.winning ? "This card is winning the trick so far." : "Another card is winning the trick so far." });
  return tags;
}

import type { SearchResult } from "../../bots/mcts";
import { measure, numWord, whyNotWith, type Fact, type WhyRules } from "../../core/why-not";
import { insightText, count } from "../../core/insight";
import { basePacketNumbers, checkNumbers, list, smartLines, type BasePacket, type MoveText, type StrategyTag } from "../../core/packet";
import {
  applyMove,
  ends,
  handPips,
  isDouble,
  legalMoves,
  moveNotation,
  moveRuleIds,
  pipsOf,
  PLAYER_NAMES,
  playable,
  target,
  TILES,
  tileName,
  type DominoMove,
  type DominoState, gameResult
} from "./engine";

export interface DominoPacket extends BasePacket {
  kind: "play" | "draw" | "pass";
  tile: string | null;
  end: "L" | "R" | null;
  lead: boolean;
  double: boolean;
  /** The tile was the heaviest the player could play. */
  heaviest: boolean;
  pips: number;
  /** Open ends after the move (null if a new hand started). */
  endsAfter: [number, number] | null;
  /** Tiles left in each hand after the move (before any new deal). */
  tilesLeft: number[];
  stockLeft: number;
  /** After this move the opponent holds no tile that fits. */
  foeStuck: boolean;
  /** The mover's own tiles that fit the new ends. */
  ownFits: number;
  /** How the hand ended, if this move ended it. */
  handEnd: { winner: number | null; points: number; blocked: boolean; pips: number[] } | null;
  scores: number[];
  matchOver: boolean;
  /** What the move changed (see insightFacts). */
  insight?: DominoInsight;
}

export interface DominoInsight {
  /** For each open end after the move: its number, and how many tiles with that number are not on the line yet. */
  ends: Array<{ n: number; out: number }>;
}

const WHY_RULES: WhyRules<DominoState, DominoMove> = {
  turn: (s) => s.toMove,
  moves: legalMoves,
  apply: applyMove,
  result: gameResult,
  notation: (_s, m) => moveNotation(m),
  names: PLAYER_NAMES,
  repliesKnown: false,
};

/** Facts to compare moves by: drawing instead of playing, and how many pips a play sheds from the hand. */
function moveFacts(before: DominoState, move: DominoMove): Fact[] {
  void before;
  if (move.kind === "draw") return [{ key: "draw", rank: 60, bad: "It would draw instead of playing a tile." }];
  if (move.kind !== "play") return [];
  return [measure("pips", 30, pipsOf(move.tile), "high", (a, p, pn) => `It sheds ${a === 0 ? "the blank tile" : `a tile of ${count(a, "pip", "pips")}`}, against ${p} for ${pn}; pips left in hand can score for the other player.`, 3)];
}

/** Why the bot passed over `alt`: the first engine fact that tells it apart from the move played. */
export function whyNot(before: Parameters<typeof WHY_RULES.apply>[0], played: Parameters<typeof WHY_RULES.apply>[1], alt: string): string | null {
  return whyNotWith(WHY_RULES, before, played, alt, moveFacts);
}

/** Engine facts: how many tiles that match each open end are still unplayed (public: 7 per number, minus the line). */
export function insightFacts(before: DominoState, move: DominoMove): { insight?: DominoInsight } {
  if (move.kind !== "play") return {};
  const after = applyMove(before, move);
  const e = ends(after);
  if (!e || after.hand !== before.hand) return {};
  const onLine = new Set(after.line.map((x) => x.tile));
  const out = (n: number) => TILES.filter(([a, b], t) => (a === n || b === n) && !onLine.has(t)).length;
  const nums = e[0] === e[1] ? [e[0]] : [e[0], e[1]];
  return { insight: { ends: nums.map((n) => ({ n, out: out(n) })) } };
}

const NUMW = ["no", "one", "two", "three", "four", "five", "six", "seven"];

/** Layer 1b: how many tiles can still match each open end. */
function insightLine(p: DominoPacket): string | null {
  const ins = p.insight;
  if (!ins || p.handEnd) return null;
  const dead = ins.ends.filter((x) => x.out === 0);
  const live = ins.ends.filter((x) => x.out > 0 && x.out <= 2);
  const parts: string[] = [];
  if (dead.length) parts.push(`Every ${list(dead.map((x) => String(x.n)))} is already on the line, so ${dead.length === 1 ? "that end is" : "those ends are"} closed for good.`);
  for (const x of live) parts.push(`Only ${NUMW[x.out]} tile${x.out === 1 ? "" : "s"} with a ${x.n} ${x.out === 1 ? "is" : "are"} still unplayed, so the ${x.n} end is close to closing.`);
  return insightText(parts);
}

export function buildFactPacket(before: DominoState, move: DominoMove, search: SearchResult<DominoMove>, prevMoverWinPct: number): DominoPacket {
  const p = before.toMove;
  const foe = 1 - p;
  const legal = legalMoves(before);
  const after = applyMove(before, move);
  const key = moveNotation(move);
  const chosen = search.candidates.find((c) => moveNotation(c.move) === key);
  const winPct = Math.round((chosen ? chosen.winRate : prevMoverWinPct / 100) * 100);
  const handEnded = after.hand !== before.hand || (after.lastHand && after.lastHand.hand === before.hand && after.lastHand !== before.lastHand);
  const plays = legal.filter((m) => m.kind === "play") as Array<{ kind: "play"; tile: number; end: "L" | "R" }>;
  const maxPips = Math.max(0, ...plays.map((m) => pipsOf(m.tile)));
  const lh = handEnded ? after.lastHand! : null;
  const sameHand = !handEnded;
  const tileNow = move.kind === "play" ? move.tile : -1;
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
    tile: move.kind === "play" ? tileName(move.tile) : null,
    end: move.kind === "play" && before.line.length ? move.end : null,
    lead: move.kind === "play" && before.line.length === 0,
    double: tileNow >= 0 && isDouble(tileNow),
    heaviest: tileNow >= 0 && plays.length > 1 && pipsOf(tileNow) === maxPips,
    pips: tileNow >= 0 ? pipsOf(tileNow) : 0,
    endsAfter: sameHand ? ends(after) : null,
    tilesLeft: sameHand ? after.hands.map((h) => h.length) : before.hands.map((h, i) => (i === p && move.kind === "play" ? h.length - 1 : h.length)),
    stockLeft: sameHand ? after.stock.length : before.stock.length,
    foeStuck: sameHand && move.kind === "play" && after.line.length > 0 && playable(after, foe).length === 0,
    ownFits: sameHand && move.kind === "play" ? playable({ ...after, toMove: p }, p).length : 0,
    handEnd: lh ? { winner: lh.winner, points: lh.points, blocked: lh.blocked, pips: lh.pips } : null,
    scores: after.scores.slice(),
    matchOver: after.scores.some((x) => x >= target(before.options)),
    ...insightFacts(before, move)
  };
}

export function explainMove(p: DominoPacket): MoveText {
  const who = PLAYER_NAMES[p.player];
  const foe = PLAYER_NAMES[1 - p.player];
  let what: string;
  if (p.kind === "draw") what = `${who} has no tile that fits, so draws from the boneyard.`;
  else if (p.kind === "pass") what = `${who} has no tile that fits and passes.`;
  else if (p.lead) what = `${who} leads the ${p.tile}.`;
  else what = `${who} plays the ${p.tile} on the ${p.end === "L" ? "left" : "right"} end.`;
  if (p.endsAfter && p.kind === "play" && !p.lead) what += ` The open ends are now ${p.endsAfter[0]} and ${p.endsAfter[1]}.`;
  if (p.handEnd) {
    const h = p.handEnd;
    if (h.winner === null) what += ` Neither player can go on, and the pips are tied at ${h.pips[0]}, so nobody scores.`;
    else if (h.blocked) what += ` The hand is blocked. ${PLAYER_NAMES[h.winner]} has fewer pips (${h.pips[h.winner]} against ${h.pips[1 - h.winner]}) and scores ${h.points} points.`;
    else what += ` That was ${who}'s last tile, so ${who} wins the hand and scores ${h.points} points.`;
    what += ` The score is ${p.scores[0]} to ${p.scores[1]}.`;
  }
  const why: string[] = [];
  if (p.kind === "draw") why.push("In the draw game, a player who cannot match either end draws until they can.");
  else if (p.kind === "pass") why.push("A player with no matching tile must pass.");
  else if (p.lead) why.push(p.ruleIds.includes("deal") ? "In the first hand, the highest double leads." : "The winner of the last hand leads any tile.");
  else why.push("A tile must match the number on the open end it joins.");
  if (p.handEnd && !p.handEnd.blocked && p.handEnd.winner !== null) why.push("Going out scores the pips left in the opponent's hand.");
  const smart = smartLines(p, PLAYER_NAMES);
  if (p.foeStuck && !p.handEnd) smart.push(`${foe} holds no tile that fits these ends.`);
  return { what, insight: insightLine(p), why: why.join(" "), smart: smart.length ? smart.join(" ") : null };
}

export function checkTextAgainstPacket(text: string, p: DominoPacket): string[] {
  return checkNumbers(text, [...basePacketNumbers(p), ...(p.handEnd ? [p.handEnd.points, ...p.handEnd.pips] : [])]);
}

export function strategyTags(p: DominoPacket): StrategyTag[] {
  const who = PLAYER_NAMES[p.player];
  const foe = PLAYER_NAMES[1 - p.player];
  const tags: StrategyTag[] = [];
  if (p.handEnd) {
    if (p.handEnd.blocked) return [{ id: "capture", label: "Blocked", detail: p.handEnd.winner === null ? "Tied on pips." : `${PLAYER_NAMES[p.handEnd.winner]} wins on fewer pips.` }];
    return [{ id: "capture", label: "Domino", detail: `${who} goes out and scores ${foe}'s pips.` }];
  }
  if (p.kind === "draw") return [{ id: "risk", label: "Draw", detail: "No tile fits. Every tile drawn adds pips to the hand." }];
  if (p.kind === "pass") return [{ id: "risk", label: "Pass", detail: `${foe} gets to play again.` }];
  if (p.legalMoveCount === 1 && !p.lead) tags.push({ id: "only", label: "Only move", detail: "No other tile fits." });
  if (p.foeStuck) tags.push({ id: "multi", label: "Lock out", detail: `${foe} has nothing that fits ${p.endsAfter ? `${p.endsAfter[0]} or ${p.endsAfter[1]}` : "the ends"}.` });
  if (p.double) tags.push({ id: "king", label: "Double", detail: "A double matches only one number, so it is the hardest tile to place. Getting it out early is usually wise." });
  if (p.heaviest && !p.double) tags.push({ id: "quiet", label: "Shed weight", detail: `The heaviest tile ${who} could play, so fewer pips are left if the hand goes against them.` });
  if (p.ownFits >= 2 && !p.foeStuck) tags.push({ id: "safe", label: "Keep options", detail: `${who} still has ${p.ownFits} tiles that fit the new ends.` });
  if (p.ownFits === 0 && p.tilesLeft[p.player] > 0) tags.push({ id: "risk", label: "No follow-up", detail: `None of ${who}'s remaining tiles fits the new ends.` });
  if (tags.length === 0) tags.push({ id: "quiet", label: "Build the line", detail: "Plays a tile while keeping numbers the opponent may lack." });
  return tags;
}

export { TILES, handPips, list };

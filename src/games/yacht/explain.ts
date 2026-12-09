import { insightText, count } from "../../core/insight";
import { measure, numWord, whyNotWith, type Fact, type WhyRules } from "../../core/why-not";
import { basePacketNumbers, checkNumbers, smartLines, type BasePacket, type MoveText, type StrategyTag } from "../../core/packet";
import { BOX_AVG, type YachtSearch } from "./bot";
import { BONUS, BONUS_AT, BOX_NAMES, boxScore, moveNotation, moveRuleIds, openBoxes, PLAYER_NAMES, total, UPPER, upperTotal, type Box, type YachtMove, type YachtState, legalChoices, gameResult, applyMove } from "./engine";

export interface YachtPacket extends BasePacket {
  kind: "roll" | "score";
  /** Roll number this turn (1 = first roll). */
  rollNo: number;
  keep: number[];
  /** Dice before the move (null before the first roll). */
  diceBefore: number[] | null;
  /** Dice after a roll. */
  diceAfter: number[] | null;
  box: Box | null;
  points: number;
  /** The usual score of that box, rounded. */
  par: number;
  /** Best points available right now, and in which box (for scoring moves). */
  bestNow: { box: Box; points: number } | null;
  totals: number[];
  /** Number-box total for the mover after the move, and whether the bonus is reached. */
  upper: number;
  bonusReached: boolean;
  boxesLeft: number;
  /** What the move changed (see insightFacts). */
  insight?: YachtInsight;
}

export interface YachtInsight {
  /** Empty boxes after the move: [mover, opponent]. */
  boxesLeft: number[];
  /** Number boxes (ones to sixes) still empty for the mover, and the most they could still add. */
  upperLeft: number;
  upperMax: number;
  /** The number-box bonus is in play. */
  bonusOn: boolean;
}

const WHY_RULES: WhyRules<YachtState, YachtMove> = {
  turn: (s) => s.toMove,
  moves: (s) => legalChoices(s) as YachtMove[],
  // A re-roll's dice are not known in advance, so only scoring moves are played out here.
  apply: (s, m) => (m.kind === "score" ? applyMove(s, m) : s),
  result: gameResult,
  notation: (s, m) => moveNotation(m, s.dice === null),
  names: PLAYER_NAMES,
  repliesKnown: false,
};

/** Facts to compare moves by: points scored now, when both moves score. */
function moveFacts(before: YachtState, move: YachtMove): Fact[] {
  if (move.kind !== "score" || !before.dice) return [];
  return [measure("points", 50, boxScore(move.box, before.dice), "high", (a, p, pn) => `It scores ${count(a, "point", "points")} in ${BOX_NAMES[move.box]}, against ${numWord(p)} for ${pn}.`)];
}

/** Why the bot passed over `alt`: the first engine fact that tells it apart from the move played. */
export function whyNot(before: Parameters<typeof WHY_RULES.apply>[0], played: Parameters<typeof WHY_RULES.apply>[1], alt: string): string | null {
  return whyNotWith(WHY_RULES, before, played, alt, moveFacts);
}

/** Engine facts after a scoring move: boxes left on both sheets, and what the number boxes can still add. */
export function insightFacts(before: YachtState, move: YachtMove): { insight?: YachtInsight } {
  if (move.kind !== "score") return {};
  const seat = before.toMove;
  const sheet = { ...before.sheets[seat], [move.box]: boxScore(move.box, before.dice!) };
  const after = { ...before, sheets: before.sheets.map((x, i) => (i === seat ? sheet : x)) };
  const open = UPPER.filter((b) => sheet[b] === undefined || sheet[b] === null);
  return {
    insight: {
      boxesLeft: [openBoxes(after, seat).length, openBoxes(after, 1 - seat).length],
      upperLeft: open.length,
      upperMax: open.reduce((a, b) => a + 5 * (UPPER.indexOf(b) + 1), 0),
      bonusOn: before.options.upperBonus,
    },
  };
}

/** Layer 1b: the scoreboard in plain words, and the number-box bonus. */
function insightLine(p: YachtPacket): string | null {
  const ins = p.insight;
  if (!ins || p.kind !== "score") return null;
  const who = PLAYER_NAMES[p.player];
  const foe = PLAYER_NAMES[1 - p.player];
  const parts: string[] = [];
  const a = p.totals[p.player];
  const b = p.totals[1 - p.player];
  const left = ins.boxesLeft[0] === ins.boxesLeft[1] ? `${ins.boxesLeft[0]} boxes left each` : `${ins.boxesLeft[0]} boxes left to ${foe}'s ${ins.boxesLeft[1]}`;
  if (ins.boxesLeft[0] > 0 || ins.boxesLeft[1] > 0) parts.push(a === b ? `The scores are level at ${a}, with ${left}.` : `${a > b ? who : foe} leads ${Math.max(a, b)} to ${Math.min(a, b)}, with ${left}.`);
  if (ins.bonusOn && UPPER.includes(p.box!) && !p.bonusReached) {
    const need = BONUS_AT - p.upper;
    const face = UPPER.indexOf(p.box!) + 1;
    const reachableBefore = ins.upperMax + 5 * face >= BONUS_AT - (p.upper - p.points);
    if (ins.upperMax < need) {
      if (reachableBefore) parts.push(`That puts the number-box bonus out of reach for ${who}.`);
    }
    else if (ins.upperLeft > 0) parts.push(`${who} needs ${need} more in the number boxes for the bonus, with ${ins.upperLeft} of them left.`);
  }
  return insightText(parts);
}

export function buildFactPacket(before: YachtState, move: YachtMove, search: YachtSearch, prevMoverWinPct: number): YachtPacket {
  const seat = before.toMove;
  const keyOf = (m: { kind: string; keep?: number[]; box?: Box }) => (m.kind === "score" ? `s:${m.box}` : `r:${(m.keep ?? []).join("")}`);
  const idx = search.candidates.findIndex((c) => keyOf(c.move) === keyOf(move));
  const chosen = idx >= 0 ? search.candidates[idx] : null;
  const winPct = Math.round((chosen ? chosen.winRate : prevMoverWinPct / 100) * 100);
  const sheet = { ...before.sheets[seat] };
  let points = 0;
  if (move.kind === "score") {
    points = boxScore(move.box, before.dice!);
    sheet[move.box] = points;
  }
  const after = { ...before, sheets: before.sheets.map((x, i) => (i === seat ? sheet : x)) };
  const best = before.dice
    ? openBoxes(before, seat)
        .map((b) => ({ box: b, points: boxScore(b, before.dice!) }))
        .sort((a, b) => b.points - a.points)[0]
    : null;
  const first = before.dice === null;
  return {
    ply: before.ply,
    player: seat,
    notation: moveNotation(move, first),
    ruleIds: moveRuleIds(before, move),
    legalMoveCount: search.candidates.length,
    candidates: search.candidates.slice(0, 3).map((c) => ({ notation: moveNotation(c.move, first), winRate: Math.round(c.winRate * 100), visits: c.visits })),
    winPct,
    p0WinPct: seat === 0 ? winPct : 100 - winPct,
    swing: winPct - prevMoverWinPct,
    reaction: null,
    keyMoment: false,
    kind: move.kind,
    rollNo: move.kind === "roll" ? before.rolls + 1 : before.rolls,
    keep: move.kind === "roll" ? move.keep : [],
    diceBefore: before.dice,
    diceAfter: move.kind === "roll" ? [...move.keep, ...move.result].sort((a, b) => a - b) : null,
    box: move.kind === "score" ? move.box : null,
    points,
    par: move.kind === "score" ? Math.round(BOX_AVG[move.box]) : 0,
    bestNow: move.kind === "score" && best ? best : null,
    totals: [0, 1].map((q) => total(after, q)),
    upper: upperTotal(sheet),
    bonusReached: before.options.upperBonus && upperTotal(sheet) >= BONUS_AT,
    boxesLeft: openBoxes(after, seat).length,
    ...insightFacts(before, move)
  };
}

const showDice = (d: number[]) => d.join(" ");

export function explainMove(p: YachtPacket): MoveText {
  const who = PLAYER_NAMES[p.player];
  let what: string;
  if (p.kind === "roll" && p.rollNo === 1) what = `${who} rolls: ${showDice(p.diceAfter!)}.`;
  else if (p.kind === "roll") what = p.keep.length ? `${who} keeps ${showDice(p.keep)} and rolls the rest: ${showDice(p.diceAfter!)}.` : `${who} rolls all five dice again: ${showDice(p.diceAfter!)}.`;
  else what = `${who} scores ${p.points} point${p.points === 1 ? "" : "s"} in ${BOX_NAMES[p.box!]} with ${showDice(p.diceBefore!)}.`;
  if (p.kind === "score" && p.bonusReached && UPPER.includes(p.box!) && p.upper - p.points < BONUS_AT) what += ` That reaches ${BONUS_AT} in the number boxes, worth a ${BONUS} point bonus.`;
  const why: string[] = [];
  if (p.kind === "roll" && p.rollNo === 1) why.push("Each turn starts by rolling all five dice.");
  else if (p.kind === "roll") why.push(`A player may roll any of the dice again, up to two times a turn. This is roll ${p.rollNo} of 3.`);
  else why.push("After the last roll, or earlier if you like, you must score the dice in one empty box, even if it scores nothing.");
  const smart = smartLines(p, PLAYER_NAMES, true);
  if (p.kind === "score" && p.bestNow && p.bestNow.box !== p.box && p.bestNow.points > p.points) smart.push(`It could have taken ${p.bestNow.points} points in ${BOX_NAMES[p.bestNow.box]}, but that box usually earns more later.`);
  return { what, insight: insightLine(p), why: why.join(" "), smart: smart.length ? smart.join(" ") : null };
}

export function checkTextAgainstPacket(text: string, p: YachtPacket): string[] {
  return checkNumbers(text, [...basePacketNumbers(p), p.points, p.par, BONUS, ...(p.bestNow ? [p.bestNow.points] : []), ...p.totals]);
}

export function strategyTags(p: YachtPacket): StrategyTag[] {
  const who = PLAYER_NAMES[p.player];
  if (p.kind === "roll") {
    if (p.rollNo === 1) return [{ id: "quiet", label: "Opening roll", detail: "Look at what the dice offer before choosing a target." }];
    const c = [0, 0, 0, 0, 0, 0, 0];
    for (const x of p.keep) c[x]++;
    const max = Math.max(...c);
    const distinct = new Set(p.keep).size;
    if (p.keep.length === 0) return [{ id: "risk", label: "Fresh start", detail: "Nothing worth keeping; all five dice go again." }];
    if (max >= 2 && distinct <= 2) return [{ id: "threat", label: "Chase a set", detail: `Keeps matching dice, aiming at a Yacht, Four of a Kind, Full House or a number box.` }];
    if (distinct === p.keep.length && p.keep.length >= 3) return [{ id: "threat", label: "Chase a straight", detail: "Keeps a run of different numbers, aiming at a straight." }];
    return [{ id: "quiet", label: "Keep the best", detail: "Keeps the dice that give the most ways to score well." }];
  }
  const tags: StrategyTag[] = [];
  if (p.box === "yacht" && p.points === 50) tags.push({ id: "capture", label: "Yacht", detail: "Five of a kind: the best box on the sheet." });
  if (p.bonusReached && UPPER.includes(p.box!)) tags.push({ id: "multi", label: "Bonus", detail: `${who} has ${p.upper} in the number boxes, past ${BONUS_AT}.` });
  if (p.points === 0) tags.push({ id: "risk", label: "Scratch", detail: `${who} gives up ${BOX_NAMES[p.box!]} to avoid wasting a better box.` });
  else if (p.points >= p.par + 5) tags.push({ id: "king", label: "Above par", detail: `${p.points} points, where ${BOX_NAMES[p.box!]} usually earns about ${p.par}.` });
  else if (p.points < p.par - 4) tags.push({ id: "risk", label: "Below par", detail: `Only ${p.points} where ${BOX_NAMES[p.box!]} usually earns about ${p.par}, but the other boxes would lose more.` });
  if (tags.length === 0) tags.push({ id: "safe", label: "Fair score", detail: `${p.points} points, close to what ${BOX_NAMES[p.box!]} usually earns.` });
  return tags;
}

import type { PlayerId } from "../../core/game";
import { measure, numWord, whyNotWith, type Fact, type WhyRules } from "../../core/why-not";
import type { SearchResult } from "../../bots/mcts";
import { insightText, count } from "../../core/insight";
import { basePacketNumbers, checkNumbers, list, smartLines, type BasePacket, type MoveText, type StrategyTag } from "../../core/packet";
import {
  applyMove,
  bridges,
  cellName,
  distances,
  keyCells,
  legalMoves,
  mark,
  moveNotation,
  moveRuleIds,
  neighbors,
  PLAYER_NAMES,
  winningChain,
  type HexMove,
  type HexState, hexEngine
} from "./engine";

export interface HexPacket extends BasePacket {
  swap: boolean;
  /** Red's first stone, placed while the swap rule is on. */
  offer: boolean;
  /** The cell the stone went on (for a swap, the mirrored cell). */
  cell: string;
  /** The cell Red's stone stood on before a swap. */
  swappedFrom: string | null;
  /** The winning chain, when this move connected. */
  chain: string[];
  /** Empty cells each side still needs, before and after the move. */
  myBefore: number;
  myAfter: number;
  foeBefore: number;
  foeAfter: number;
  /** Own stones this stone forms a two-cell bridge with (both shared cells empty). */
  bridgedTo: string[];
  /** Own stones this stone touches. */
  touching: number;
  /** Cells where the mover could connect next turn (when one cell is missing). */
  winCells: string[];
  /** Cells where the opponent could connect next turn. */
  foeWinCells: string[];
  /** What the move changed (see insightFacts). */
  insight?: HexInsight;
}

export interface HexInsight {
  /** Opponent bridges this stone cut into: the two stones, and the cell that still saves the link. */
  intrusions: Array<{ stones: [string, string]; reply: string }>;
}

const WHY_RULES: WhyRules<HexState, HexMove> = {
  turn: (s) => s.toMove,
  moves: legalMoves,
  apply: applyMove,
  result: (s) => hexEngine.result(s),
  notation: moveNotation,
  names: PLAYER_NAMES,
};

/** Facts to compare moves by: the fewest empty cells each side still needs to connect. */
function moveFacts(before: HexState, move: HexMove): Fact[] {
  if (move.swap) return [];
  const me = before.toMove;
  const foe = (1 - me) as PlayerId;
  const after = applyMove(before, move);
  const need = (p: PlayerId) => Math.min(99, distances(after, p).dist);
  const stones = (k: number) => count(k, "more stone", "more stones");
  return [
    measure("my-need", 60, need(me), "low", (a, p, pn) => `After it, ${PLAYER_NAMES[me]} would need at least ${stones(a)} to connect, against ${numWord(p)} after ${pn}.`),
    measure("foe-need", 55, need(foe), "high", (a, p, pn) => `After it, ${PLAYER_NAMES[foe]} would need only ${stones(a)} to connect, against ${numWord(p)} after ${pn}.`),
  ];
}

/** Why the bot passed over `alt`: the first engine fact that tells it apart from the move played. */
export function whyNot(before: Parameters<typeof WHY_RULES.apply>[0], played: Parameters<typeof WHY_RULES.apply>[1], alt: string): string | null {
  return whyNotWith(WHY_RULES, before, played, alt, moveFacts);
}

/** Engine facts: which of the opponent's bridges this stone cuts into. */
export function insightFacts(before: HexState, move: HexMove): { insight: HexInsight } {
  const intrusions: HexInsight["intrusions"] = [];
  if (!move.swap) {
    const foeMark = mark((1 - before.toMove) as PlayerId);
    const name = (x: number) => cellName(before.n, x);
    const br = bridges(before.n);
    for (let a = 0; a < before.cells.length; a++) {
      if (before.cells[a] !== foeMark) continue;
      for (const { to, via } of br[a]) {
        if (to < a || before.cells[to] !== foeMark) continue;
        if (before.cells[via[0]] !== 0 || before.cells[via[1]] !== 0) continue;
        const i = via.indexOf(move.cell);
        if (i < 0) continue;
        intrusions.push({ stones: [name(a), name(to)], reply: name(via[1 - i]) });
      }
    }
  }
  return { insight: { intrusions } };
}

const INF = 1 << 20;
const cap = (d: number) => (d >= INF ? 99 : d);

export function buildFactPacket(before: HexState, move: HexMove, search: SearchResult<HexMove>, prevMoverWinPct: number): HexPacket {
  const p = before.toMove;
  const foe = (1 - p) as PlayerId;
  const after = applyMove(before, move);
  const legal = legalMoves(before);
  const chosen = search.candidates.find((c) => c.move.swap === move.swap && c.move.cell === move.cell);
  const winPct = legal.length === 1 || !chosen ? prevMoverWinPct : Math.round(chosen.winRate * 100);
  const name = (x: number) => cellName(before.n, x);
  const myAfter = cap(distances(after, p).dist);
  const foeAfter = cap(distances(after, foe).dist);
  const chain = winningChain(after, p);
  const bridged = move.swap
    ? []
    : bridges(before.n)[move.cell].filter((b) => after.cells[b.to] === mark(p) && after.cells[b.via[0]] === 0 && after.cells[b.via[1]] === 0).map((b) => name(b.to));
  return {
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
    swap: move.swap,
    offer: before.ply === 0 && before.options.swap && !move.swap,
    cell: name(move.cell),
    swappedFrom: move.swap ? name(before.cells.indexOf(1)) : null,
    chain: chain ? chain.map(name).sort() : [],
    myBefore: cap(distances(before, p).dist),
    myAfter,
    foeBefore: cap(distances(before, foe).dist),
    foeAfter,
    bridgedTo: bridged,
    touching: move.swap ? 0 : neighbors(before.n)[move.cell].filter((x) => after.cells[x] === mark(p)).length,
    winCells: !chain && myAfter === 1 ? keyCells(after, p).map(name) : [],
    foeWinCells: !chain && foeAfter === 1 ? keyCells(after, foe).map(name) : [],
    ...insightFacts(before, move)
  };
}

const edges = (p: number) => (p === 0 ? "top and bottom" : "left and right");

export function explainMove(p: HexPacket): MoveText {
  const who = PLAYER_NAMES[p.player];
  let what: string;
  if (p.swap) what = `${who} uses the swap: Red's stone on ${p.swappedFrom} becomes a Blue stone on ${p.cell}.`;
  else what = `${who} places a stone on ${p.cell}.`;
  if (p.chain.length) what += ` That completes a chain joining ${edges(p.player)}, and ${who} wins.`;
  const why: string[] = [];
  if (p.swap) why.push("Under the swap rule, Blue may take over Red's first stone instead of placing one. It is mirrored across the long diagonal so it serves Blue's direction.");
  else if (p.offer) why.push("Any empty cell is legal, but the swap rule is on: Blue may take this stone. So Red opens near the edge, a stone useful enough to matter but not so strong that taking it is an easy choice.");
  else why.push("Any empty cell is a legal place for a stone.");
  if (p.chain.length) why.push(`A chain of touching stones between your own two edges wins. ${who}'s edges are ${edges(p.player)}.`);
  if (p.legalMoveCount === 1) why.push(`This was ${who}'s only legal move.`);
  const smart = smartLines(p, PLAYER_NAMES);
  return { what, insight: insightLine(p), why: why.join(" "), smart: smart.length ? smart.join(" ") : null };
}

/** Layer 1b: bridge cuts, and the race to connect in plain words. */
function insightLine(p: HexPacket): string | null {
  if (p.chain.length || p.offer || p.swap) return null;
  const who = PLAYER_NAMES[p.player];
  const foe = PLAYER_NAMES[1 - p.player];
  const parts: string[] = [];
  const cut = p.insight?.intrusions[0];
  if (cut) parts.push(`It cuts into ${foe}'s bridge between ${cut.stones[0]} and ${cut.stones[1]}; ${foe} keeps the link only by playing ${cut.reply}.`);
  if (p.myAfter < 99 && p.foeAfter < 99) {
    const race = `${who} needs at least ${p.myAfter} more stone${p.myAfter === 1 ? "" : "s"} to connect, ${foe} ${p.foeAfter}`;
    // The opponent moves next, so a tie favours them.
    const lead = p.myAfter < p.foeAfter ? `, so ${who} is closer to connecting` : p.myAfter > p.foeAfter ? `, so ${foe} is closer to connecting` : `, and ${foe} moves next`;
    parts.push(`${race}${lead}.`);
  }
  return insightText(parts);
}

export function checkTextAgainstPacket(text: string, p: HexPacket): string[] {
  const problems = checkNumbers(text, [...basePacketNumbers(p), p.myAfter, p.foeAfter, p.myBefore, p.foeBefore]);
  const allowed = new Set<string>([
    p.cell,
    p.swappedFrom ?? "",
    ...p.chain,
    ...p.bridgedTo,
    ...p.winCells,
    ...p.foeWinCells,
    ...(p.insight?.intrusions.flatMap((x) => [...x.stones, x.reply]) ?? []),
    ...p.candidates.map((c) => c.notation),
  ]);
  for (const sq of text.match(/\b[a-k](?:10|11|[1-9])\b/g) ?? []) if (!allowed.has(sq)) problems.push(`cell ${sq} is not in the facts`);
  return problems;
}

export function strategyTags(p: HexPacket): StrategyTag[] {
  const who = PLAYER_NAMES[p.player];
  const foe = PLAYER_NAMES[1 - p.player];
  if (p.chain.length) return [{ id: "capture", label: "Connection", detail: `${who}'s chain joins ${edges(p.player)}.` }];
  const tags: StrategyTag[] = [];
  if (p.swap) {
    tags.push({ id: "king", label: "Swap", detail: `Blue judged Red's opening stone too strong to leave with Red, so Blue takes it.` });
    return tags;
  }
  if (p.offer) tags.push({ id: "king", label: "Swap", detail: "Red keeps the first stone modest, so that Blue's choice to swap or not is a real one." });
  if (p.legalMoveCount === 1) tags.push({ id: "only", label: "Only move", detail: "Every other move was against the rules." });
  if (p.winCells.length >= 2) tags.push({ id: "multi", label: "Double threat", detail: `${who} can connect at ${list(p.winCells.slice(0, 3))}${p.winCells.length > 3 ? " and more" : ""}. ${foe} cannot block them all.` });
  else if (p.winCells.length === 1) tags.push({ id: "threat", label: "Threat", detail: `${who} connects at ${p.winCells[0]} next turn unless ${foe} blocks it.` });
  if (p.foeAfter > p.foeBefore) {
    tags.push({ id: "safe", label: "Block", detail: `${foe} now needs ${p.foeAfter} more stones to connect, up from ${p.foeBefore}.` });
  }
  if (p.bridgedTo.length) {
    tags.push({ id: "threat", label: "Bridge", detail: `Linked to ${list(p.bridgedTo)} by a bridge: two empty cells join them, so if ${foe} takes one, ${who} takes the other.` });
  }
  if (p.foeWinCells.length) tags.push({ id: "risk", label: "Allows a win", detail: `${foe} can connect at ${list(p.foeWinCells.slice(0, 3))}.` });
  if (tags.length === 0 || (tags.length === 1 && tags[0].id === "only")) {
    if (p.myAfter < p.myBefore) tags.push({ id: "quiet", label: "Advance", detail: `${who} now needs ${p.myAfter} more stones to connect, down from ${p.myBefore}.` });
    else tags.push({ id: "quiet", label: "Position", detail: `Does not shorten ${who}'s shortest path right now; such stones usually back up a group or block a route.` });
  }
  return tags;
}

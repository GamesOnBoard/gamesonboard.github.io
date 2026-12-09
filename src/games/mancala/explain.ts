import type { PlayerId } from "../../core/game";
import { measure, numWord, whyNotWith, type Fact, type WhyRules } from "../../core/why-not";
import type { SearchResult } from "../../bots/mcts";
import { insightText, count, possessive } from "../../core/insight";
import { basePacketNumbers, checkNumbers, list, smartLines, type BasePacket, type MoveText, type StrategyTag } from "../../core/packet";
import {
  applyMove,
  legalMoves,
  moveNotation,
  moveRuleIds,
  opposite,
  ownerOf,
  pitName,
  totalSeeds,
  pitsOf,
  playablePits,
  PLAYER_NAMES,
  sow,
  STORE,
  type MancalaMove,
  type MancalaState, mancalaEngine
} from "./engine";

export interface MancalaPacket extends BasePacket {
  oware: boolean;
  pit: string;
  seeds: number;
  /** Where the last seed landed (a pit name or a store). */
  last: string;
  lastInStore: boolean;
  extraTurn: boolean;
  skippedOrigin: boolean;
  captured: number;
  capturedFrom: string[];
  grandSlam: boolean;
  mustFeed: boolean;
  stores: { mine: number; theirs: number };
  /** Kalah: the mover's pits that now end exactly in their store next turn. */
  storeShots: string[];
  /** Kalah: opponent's pits that could capture next turn, and how many seeds. */
  foeCaptures: Array<{ pit: string; seeds: number }>;
  /** What the move changed (see insightFacts). */
  insight?: MancalaInsight;
}

export interface MancalaInsight {
  /** The opponent's best capture before the move (as if it were their turn), if this move took it away. */
  stopped: { pit: string; seeds: number } | null;
  /** Seeds a store needs to hold to win outright: more than half of all seeds. */
  winAt: number;
}

const WHY_RULES: WhyRules<MancalaState, MancalaMove> = {
  turn: (s) => s.toMove,
  moves: legalMoves,
  apply: applyMove,
  result: (s) => mancalaEngine.result(s),
  notation: (_s, m) => moveNotation(m),
  names: PLAYER_NAMES,
};

/** Facts to compare moves by: seeds banked, an extra turn, and the best capture left to the opponent. */
function moveFacts(before: MancalaState, move: MancalaMove): Fact[] {
  const n = moveNotation(move);
  const me = before.toMove;
  const foe = (1 - me) as PlayerId;
  const info = sow(before, move.pit);
  const after = applyMove(before, move);
  const seeds = (k: number) => count(k, "seed", "seeds");
  const facts: Fact[] = [
    measure("banked", 70, after.pits[STORE[me]] - before.pits[STORE[me]], "high", (a, p, pn) => `It puts ${seeds(a)} in ${possessive(PLAYER_NAMES[me])} store, against ${numWord(p)} for ${pn}.`),
  ];
  if (info.extraTurn) facts.push({ key: "extra", rank: 65, miss: `It does not earn another turn; ${n} does.` });
  // Only when the opponent moves next: after an extra turn their next chance is not this position.
  if (after.toMove === foe) {
    const shot = captureShots(after, foe)[0];
    facts.push(
      measure("foe-capture", 72, shot?.seeds ?? 0, "low", (a, p, pn) =>
        p === 0 ? `It would let ${PLAYER_NAMES[foe]} capture ${seeds(a)} next turn by sowing ${pitName(shot!.pit)}; ${pn} allows no capture.` : `It would let ${PLAYER_NAMES[foe]} capture ${seeds(a)} next turn by sowing ${pitName(shot!.pit)}, against ${numWord(p)} after ${pn}.`,
      ),
    );
  }
  return facts;
}

/** Why the bot passed over `alt`: the first engine fact that tells it apart from the move played. */
export function whyNot(before: Parameters<typeof WHY_RULES.apply>[0], played: Parameters<typeof WHY_RULES.apply>[1], alt: string): string | null {
  return whyNotWith(WHY_RULES, before, played, alt, moveFacts);
}

/** Engine facts: a capture the move took away, and the winning line. */
export function insightFacts(before: MancalaState, move: MancalaMove): { insight: MancalaInsight } {
  const p = before.toMove;
  const foe = (1 - p) as PlayerId;
  const after = applyMove(before, move);
  const was = captureShots({ ...before, toMove: foe }, foe)[0];
  const now = captureShots({ ...after, toMove: foe }, foe)[0];
  const stopped = was && (!now || now.seeds < was.seeds) ? { pit: pitName(was.pit), seeds: was.seeds } : null;
  return { insight: { stopped, winAt: Math.floor(totalSeeds(before.options) / 2) + 1 } };
}

/** Layer 1b: a capture taken away, and how far each store is from winning. */
function insightLine(p: MancalaPacket): string | null {
  const ins = p.insight;
  if (!ins) return null;
  const who = PLAYER_NAMES[p.player];
  const foe = PLAYER_NAMES[1 - p.player];
  const parts: string[] = [];
  if (ins.stopped && !p.captured) parts.push(`It takes away ${foe}'s chance to capture ${seedsWord(ins.stopped.seeds)} by sowing ${ins.stopped.pit}.`);
  const need = ins.winAt - p.stores.mine;
  if (p.stores.mine < ins.winAt && need <= 8) {
    parts.push(`${who} needs ${need === 1 ? "one more seed" : `${need} more seeds`} in store to win outright (${ins.winAt}).`);
  }
  return insightText(parts);
}

/** Kalah: pits of `p` whose seeds end exactly in p's store. */
function storeShots(s: MancalaState, p: PlayerId): number[] {
  if (s.options.oware) return [];
  return pitsOf(p).filter((i) => s.pits[i] > 0 && s.pits[i] === STORE[p] - i);
}

function captureShots(s: MancalaState, p: PlayerId): Array<{ pit: number; seeds: number }> {
  const t = { ...s, toMove: p };
  return pitsOf(p)
    .filter((i) => s.pits[i] > 0)
    .map((i) => ({ pit: i, seeds: sow(t, i).captured }))
    .filter((x) => x.seeds > 0)
    .sort((a, b) => b.seeds - a.seeds);
}

export function buildFactPacket(
  before: MancalaState,
  move: MancalaMove,
  search: SearchResult<MancalaMove>,
  prevMoverWinPct: number,
): MancalaPacket {
  const p = before.toMove;
  const foe = (1 - p) as PlayerId;
  const info = sow(before, move.pit);
  const after = applyMove(before, move);
  const legal = legalMoves(before);
  const chosen = search.candidates.find((c) => c.move.pit === move.pit);
  const winPct = legal.length === 1 || !chosen ? prevMoverWinPct : Math.round(chosen.winRate * 100);
  const foeView = { ...after, toMove: foe };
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
    oware: before.options.oware,
    pit: pitName(move.pit),
    seeds: before.pits[move.pit],
    last: pitName(info.last),
    lastInStore: info.last === STORE[p],
    extraTurn: info.extraTurn,
    skippedOrigin: info.skippedOrigin,
    captured: info.captured,
    capturedFrom: info.capturedFrom.map(pitName),
    grandSlam: info.grandSlam,
    mustFeed: before.options.oware && playablePits(before).mustFeed,
    stores: { mine: after.pits[STORE[p]], theirs: after.pits[STORE[foe]] },
    storeShots: storeShots({ ...after, toMove: p }, p).map(pitName),
    foeCaptures: captureShots(foeView, foe).slice(0, 2).map((x) => ({ pit: pitName(x.pit), seeds: x.seeds })),
    ...insightFacts(before, move)
  };
}

const seedsWord = (n: number) => (n === 1 ? "1 seed" : `${n} seeds`);

export function explainMove(p: MancalaPacket): MoveText {
  const who = PLAYER_NAMES[p.player];
  const foe = PLAYER_NAMES[1 - p.player];
  let what = `${who} sows ${seedsWord(p.seeds)} from ${p.pit}`;
  what += p.lastInStore ? `, and the last one drops into their store.` : `, ending in ${p.last}.`;
  if (p.captured) {
    what += p.oware
      ? ` That captures ${seedsWord(p.captured)} from ${list(p.capturedFrom)}.`
      : ` ${who} captures ${seedsWord(p.captured)}${p.capturedFrom.length ? ` (their last seed and everything in ${p.capturedFrom[0]})` : ""}.`;
  }
  if (p.grandSlam) what += ` It would have taken every seed on ${foe}'s side, so nothing is captured.`;
  if (p.extraTurn) what += ` ${who} goes again.`;
  what += ` Stores: ${who} ${p.stores.mine}, ${foe} ${p.stores.theirs}.`;

  const why: string[] = [];
  why.push("A turn means emptying one of your own pits and sowing its seeds one by one, counter-clockwise.");
  if (p.skippedOrigin) why.push("With 12 or more seeds the sowing goes all the way round and skips the pit it started from.");
  if (p.extraTurn) why.push("Ending in your own store earns another turn.");
  if (p.captured && !p.oware) why.push("Ending in an empty pit on your own side captures that seed and the seeds opposite.");
  if (p.captured && p.oware) why.push("Ending on the opponent's side where a pit now holds 2 or 3 captures it, along with any 2s and 3s just before it.");
  if (p.grandSlam) why.push("A capture that would leave the opponent with no seeds at all captures nothing.");
  if (p.mustFeed) why.push(`${foe} had no seeds, so ${who} had to choose a pit that gives them some.`);
  if (p.legalMoveCount === 1) why.push(`This was ${who}'s only legal move.`);

  const smart = smartLines(p, PLAYER_NAMES);
  return { what, insight: insightLine(p), why: why.join(" "), smart: smart.length ? smart.join(" ") : null };
}

export function checkTextAgainstPacket(text: string, p: MancalaPacket): string[] {
  const problems = checkNumbers(text, basePacketNumbers(p));
  const allowed = new Set<string>([p.pit, p.last, ...p.capturedFrom, ...p.storeShots, ...p.foeCaptures.map((x) => x.pit), ...(p.insight?.stopped ? [p.insight.stopped.pit] : []), ...p.candidates.map((c) => c.notation)]);
  for (const x of text.match(/\b[DL][1-6]\b/g) ?? []) if (!allowed.has(x)) problems.push(`pit ${x} is not in the facts`);
  return problems;
}

export function strategyTags(p: MancalaPacket): StrategyTag[] {
  const who = PLAYER_NAMES[p.player];
  const foe = PLAYER_NAMES[1 - p.player];
  const tags: StrategyTag[] = [];
  if (p.legalMoveCount === 1) tags.push({ id: "only", label: "Only move", detail: p.mustFeed ? `Only this pit reaches ${foe}'s side.` : "Every other pit was empty." });
  if (p.captured) tags.push({ id: "capture", label: "Capture", detail: `${seedsWord(p.captured)} go into ${who}'s store.` });
  if (p.extraTurn) tags.push({ id: "king", label: "Extra turn", detail: "Ending in your store is a free move. Strong players chain these, usually starting from the pit nearest the store." });
  if (p.grandSlam) tags.push({ id: "quiet", label: "No clean sweep", detail: "Taking every seed is not allowed, so this capture is cancelled." });
  if (p.storeShots.length && !p.extraTurn) tags.push({ id: "threat", label: "Lines up a free turn", detail: `${list(p.storeShots)} now ${p.storeShots.length === 1 ? "holds" : "hold"} exactly enough seeds to end in ${who}'s store.` });
  if (p.foeCaptures.length) {
    const top = p.foeCaptures[0];
    tags.push({ id: "risk", label: "Leaves a capture", detail: `${foe} can sow ${top.pit} next and capture ${seedsWord(top.seeds)}.` });
  } else if (!p.captured) tags.push({ id: "safe", label: "Nothing to grab", detail: `${foe} has no capture available after this move.` });
  if (tags.length === 0) tags.push({ id: "quiet", label: "Build up", detail: "Keeps seeds on your own side, where they still count for you at the end." });
  return tags;
}

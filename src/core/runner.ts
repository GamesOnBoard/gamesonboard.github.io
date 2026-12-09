import type { GameResult } from "./game";
import type { BasePacket, MoveText } from "./packet";
import { branchId } from "./branch";

/** A what-if request: keep `moves` before index `at`, play `notation` there, then let the bots play on. */
export interface BranchPlan<RM> {
  moves: RM[];
  at: number;
  notation: string;
  /** Seed for the bots (and dice) after the pick. */
  seed: number;
  /**
   * Re-record every move (at = moves.length): recompute each packet's
   * engine facts with `enrich` and its text with `record`, without searching.
   */
  refresh?: boolean;
}

/** The visitor's pick, with the candidate list they saw. */
export interface Pick<RM = unknown> {
  notation: string;
  candidates: BasePacket["candidates"];
  /** The recorded move it replaces (dice games keep that turn's roll). */
  original: RM;
}

export interface Turn<S, M, P> {
  move: M;
  packet: P;
  /** The position the move is played from, when the turn changed it first (a dice roll). */
  before?: S;
}

export interface RunArgs<S, M, P extends BasePacket, RM> {
  state: S;
  over(s: S): GameResult | null;
  /**
   * One turn. With `rec`, replay that recorded move without searching (only
   * update the game's own bookkeeping); with `pick`, play the visitor's move
   * instead of the bot's (see steer); otherwise the bot searches as usual.
   */
  turn(s: S, rec: RM | null, pick: Pick<RM> | null): Turn<S, M, P>;
  apply(s: S, m: M): S;
  /** The game's attachReactions call; it is given two packets at a time. */
  react(packets: P[]): void;
  /** Explanation, fact check and the recorded shape of a move. */
  record(m: M, p: P): RM;
  /** Engine facts for the packet, recomputed when a recorded game is refreshed (see BranchPlan.refresh). */
  enrich?(before: S, m: M): Partial<P>;
  /** For a candidate the bot passed over: an engine fact on why it was worse than the move played, or null. */
  whyNot?(before: S, played: M, alt: string): string | null;
  branch?: BranchPlan<RM>;
  /** After each move is played (progress for custom games). */
  onPly?(after: S): void;
  /** Each new move once its text is final, one move behind the search. */
  onMove?(rm: RM, index: number): void;
}

/** Plays turns until the game ends; replays a branch's recorded prefix first. */
export function runTurns<S, M, P extends BasePacket, RM>(a: RunArgs<S, M, P, RM>): { moves: RM[]; result: GameResult } {
  let state = a.state;
  const moves: RM[] = [];
  const b = a.branch;
  let pending: { move: M; packet: P } | null = null;
  const finish = (t: { move: M; packet: P }) => {
    const rm = a.record(t.move, t.packet);
    moves.push(rm);
    a.onMove?.(rm, moves.length - 1);
  };
  let i = 0;
  let result: GameResult | null;
  while (!(result = a.over(state))) {
    if (b && i < b.at) {
      const rec = b.moves[i];
      const t = a.turn(state, rec, null);
      const before = t.before ?? state;
      if (b.refresh) {
        if (a.enrich) Object.assign(t.packet, a.enrich(before, t.move));
        explainOthers(a, before, t);
        moves.push(a.record(t.move, t.packet));
      } else moves.push(rec);
      state = a.apply(before, t.move);
      i++;
      continue;
    }
    if (b?.refresh) throw new Error(`The recorded game is not over after ${i} moves`);
    const pick: Pick<RM> | null =
      b && i === b.at ? { notation: b.notation, candidates: (b.moves[b.at] as { packet: P }).packet.candidates, original: b.moves[b.at] } : null;
    const t = a.turn(state, null, pick);
    // Show the candidates the visitor picked from, not the bot's fresh search.
    if (pick) t.packet.candidates = pick.candidates;
    explainOthers(a, t.before ?? state, t, !!pick);
    state = a.apply(t.before ?? state, t.move);
    a.onPly?.(state);
    if (pending) {
      a.react([pending.packet, t.packet]);
      finish(pending);
    }
    pending = t;
    i++;
  }
  if (pending) finish(pending);
  if (b && !b.refresh && b.at >= moves.length) throw new Error(`No move ${b.at} to branch from`);
  return { moves, result };
}

/** Fills each passed-over candidate's `why` from the game's engine facts. */
function explainOthers<S, M, P extends BasePacket, RM>(a: RunArgs<S, M, P, RM>, before: S, t: { move: M; packet: P }, picked = false) {
  // A visitor's pick keeps the list they picked from, with the reasons the bot's own choice gave.
  if (!a.whyNot || picked) return;
  const p = t.packet;
  const rate = p.candidates.find((c) => c.notation === p.notation)?.winRate ?? p.winPct;
  p.candidates = p.candidates.map(({ why: _old, ...c }) => {
    void _old;
    // A move rated as high as the one played lost only to chance: there is no reason to give.
    if (c.notation === p.notation || c.winRate >= rate) return c;
    const why = a.whyNot!(before, t.move, c.notation);
    return why ? { ...c, why } : c;
  });
}

interface Searched<M> {
  move: M;
  candidates: Array<{ move: M; winRate: number; visits: number }>;
}

/**
 * Turns a bot's search into the visitor's pick: the pick becomes the move,
 * rated as the visitor saw it. Without a pick the search is returned as is.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function steer<R extends Searched<any>>(search: R, pick: Pick | null, notate: (m: R["move"]) => string, legal: () => R["move"][] = () => []): R {
  if (!pick) return search;
  const found = search.candidates.find((c) => notate(c.move) === pick.notation);
  const move = found?.move ?? legal().find((m) => notate(m) === pick.notation);
  if (move === undefined) throw new Error(`${pick.notation} is not a legal move here`);
  const shown = pick.candidates.find((c) => c.notation === pick.notation);
  const rate = shown ? shown.winRate / 100 : found ? found.winRate : 0.5;
  const candidates = found
    ? search.candidates.map((c) => (c === found ? { ...c, winRate: rate } : c))
    : [...search.candidates, { move, visits: 0, winRate: rate }];
  return { ...search, move, candidates };
}

/** Rng seed for play after setup: the replay's own, or the what-if line's. */
export function playSeed(seed: number, branch?: { seed: number }): number {
  return branch ? branch.seed : seed;
}

/** A finished what-if line keeps the recorded game's details under its own id. */
export function asLine<R extends { id: string; seed: number; moves: Array<{ packet: BasePacket }>; keyMoments: number[] }>(
  from: R,
  plan: BranchPlan<unknown>,
  out: R,
): R {
  return {
    ...from,
    ...out,
    id: branchId(from.id, plan.at, plan.notation),
    presetId: (from as unknown as { presetId: string }).presetId,
    // The recorded game's seed: card games deal from it when the line is shown.
    seed: from.seed,
    keyMoments: out.moves.filter((m) => m.packet.keyMoment).map((m) => m.packet.ply),
  };
}

export type { MoveText };

/** The move fields of a recorded move (without its packet and text). */
export function moveOf<M>(rec: unknown): M {
  const { packet: _p, text: _t, ...m } = rec as { packet: unknown; text: unknown };
  return m as M;
}

interface RecordedGame {
  id: string;
  presetId: string;
  options: unknown;
  seed: number;
  players: Array<{ bot: unknown }>;
  moves: Array<{ packet: BasePacket }>;
  keyMoments: number[];
}

/**
 * Plays a what-if line from a recorded game with the game's own simulateGame:
 * same rules, deal and bots, the visitor's pick at move index `at`.
 */
export function playLine<R extends RecordedGame>(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  simulate: (args: any) => R,
  from: R,
  at: number,
  notation: string,
  seed: number,
  onMove?: (move: R["moves"][number], index: number) => void,
): R {
  const plan: BranchPlan<R["moves"][number]> = { moves: from.moves, at, notation, seed };
  const out = simulate({
    presetId: from.presetId,
    options: from.options,
    dark: from.players[0]?.bot,
    light: from.players[1]?.bot,
    bots: from.players.map((p) => p.bot),
    seed: from.seed,
    branch: plan,
    onRecord: onMove,
  });
  return asLine(from, plan, out);
}

/**
 * Re-records a stored game move by move with the current code: same moves,
 * same bot estimates, fresh engine facts (enrich) and text. Nothing is searched.
 */
export function refreshGame<R extends RecordedGame>(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  simulate: (args: any) => R,
  from: R,
): R {
  const out = simulate({
    presetId: from.presetId,
    options: from.options,
    dark: from.players[0]?.bot,
    light: from.players[1]?.bot,
    bots: from.players.map((p) => p.bot),
    seed: from.seed,
    branch: { moves: from.moves, at: from.moves.length, notation: "", seed: from.seed, refresh: true },
  });
  return { ...from, moves: out.moves };
}

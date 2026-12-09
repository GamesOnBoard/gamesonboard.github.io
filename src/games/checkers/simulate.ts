import { BOT_LEVELS, mctsSearch, type BotLevel, type SearchResult } from "../../bots/mcts";
import { mulberry32 } from "../../core/rng";
import { branchId } from "../../core/branch";
import type { GameResult } from "../../core/game";
import {
  applyMove,
  checkersEngine,
  initialState,
  legalMovesInfo,
  moveNotation,
  PLAYER_NAMES,
  type CheckersMove,
  type CheckersState,
} from "./engine";
import { attachReactions, buildFactPacket, checkTextAgainstPacket, explainMove, type FactPacket, type MoveText } from "./explain";
import type { CheckersOptions } from "./options";

export interface ReplayMove {
  from: number;
  path: number[];
  captures: number[];
  promotes: boolean;
  packet: FactPacket;
  text: MoveText;
}

export interface Replay {
  id: string;
  game: "checkers";
  presetId: string;
  options: CheckersOptions;
  seed: number;
  players: [{ side: string; bot: BotLevel }, { side: string; bot: BotLevel }];
  moves: ReplayMove[];
  result: GameResult;
  /** Ply indexes of key moments, for quick jumping in the viewer. */
  keyMoments: number[];
}

export interface SimulateArgs {
  presetId: string;
  options: CheckersOptions;
  dark: BotLevel;
  light: BotLevel;
  seed: number;
  onMove?: (ply: number) => void;
}

/** Play one bot-vs-bot game and record every move with its explanation. */
export function simulateGame(args: SimulateArgs): Replay {
  const { options, seed } = args;
  const out = playOut({
    state: initialState(options),
    levels: [args.dark, args.light],
    rng: mulberry32(seed),
    lastWinPct: [50, 50],
    onMove: args.onMove ? (_m, state) => args.onMove!(state.ply) : undefined,
  });
  return {
    id: `${args.presetId}-${seed}`,
    game: "checkers",
    presetId: args.presetId,
    options,
    seed,
    players: [
      { side: PLAYER_NAMES[0], bot: args.dark },
      { side: PLAYER_NAMES[1], bot: args.light },
    ],
    moves: out.moves,
    result: out.result,
    keyMoments: out.moves.filter((m) => m.packet.keyMoment).map((m) => m.packet.ply),
  };
}

interface PlayOutArgs {
  state: CheckersState;
  levels: [BotLevel, BotLevel];
  rng: () => number;
  /** Each bot's own estimate after its previous move. */
  lastWinPct: number[];
  /** A move chosen by the visitor, played first instead of searching, with the candidates the bot had listed. */
  forced?: { move: CheckersMove; candidates: Array<{ move: CheckersMove; winRate: number; visits: number }> };
  /** Called with each move once its text is final (the reply has been searched), and the position after it. */
  onMove?: (move: ReplayMove, after: CheckersState) => void;
}

/**
 * The bots play from a position to the end of the game. A move's text is
 * finished one move later, because the key-moment line needs the reply's
 * estimate, so onMove runs one move behind the search.
 */
function playOut(args: PlayOutArgs): { moves: ReplayMove[]; result: GameResult } {
  let state = args.state;
  const lastWinPct = [...args.lastWinPct];
  const moves: ReplayMove[] = [];
  let pending: { move: CheckersMove; packet: FactPacket; after: CheckersState } | null = null;
  const finish = (p: { move: CheckersMove; packet: FactPacket; after: CheckersState }) => {
    const text = explainMove(p.packet);
    const problems = [text.what, text.why, text.smart ?? ""].flatMap((t) => checkTextAgainstPacket(t, p.packet));
    if (problems.length) throw new Error(`Explanation failed the fact check: ${problems.join("; ")}`);
    const m = { from: p.move.from, path: p.move.path, captures: p.move.captures, promotes: p.move.promotes, packet: p.packet, text };
    moves.push(m);
    args.onMove?.(m, p.after);
  };
  let forced = args.forced;
  let result: GameResult | null = null;
  while (!(result = checkersEngine.result(state))) {
    let move: CheckersMove;
    let search: SearchResult<CheckersMove>;
    if (forced) {
      move = forced.move;
      search = { move, candidates: forced.candidates, iterations: 0 };
      forced = undefined;
    } else {
      search = mctsSearch(checkersEngine, state, args.levels[state.toMove], args.rng);
      move = search.move;
    }
    const packet = buildFactPacket(state, move, search, lastWinPct[state.toMove]);
    lastWinPct[state.toMove] = packet.winPct;
    state = applyMove(state, move);
    if (pending) {
      attachReactions([pending.packet, packet]);
      finish(pending);
    }
    pending = { move, packet, after: state };
  }
  if (pending) finish(pending);
  return { moves, result };
}

export interface BranchArgs {
  /** The recorded game to branch from. */
  replay: Replay;
  /** Moves of the recorded game kept before the visitor's pick (the pick replaces move index `at`). */
  at: number;
  /** The move the visitor picked, in the notation of the bot's candidate list. */
  notation: string;
  seed: number;
  onMove?: (move: ReplayMove, index: number) => void;
}

/**
 * What if the mover had played another of the moves its bot considered? Keep
 * the recorded game up to that move, play the visitor's pick, and let the
 * same bots play on to the end.
 */
export function simulateBranch(args: BranchArgs): Replay {
  const { replay, at } = args;
  const original = replay.moves[at];
  if (!original) throw new Error(`No move ${at} in ${replay.id}`);
  let state = initialState(replay.options);
  for (const m of replay.moves.slice(0, at)) state = applyMove(state, m);
  const n = state.options.boardSize;
  const legal = legalMovesInfo(state).moves;
  const byNotation = (name: string) => legal.find((m) => moveNotation(m, n) === name);
  const move = byNotation(args.notation);
  if (!move) throw new Error(`${args.notation} is not a legal move here`);
  // Keep the estimates the visitor saw in the candidate list.
  const candidates = original.packet.candidates.flatMap((c) => {
    const m = byNotation(c.notation);
    return m ? [{ move: m, winRate: c.winRate / 100, visits: c.visits }] : [];
  });
  const lastWinPct = [50, 50];
  for (const m of replay.moves.slice(0, at)) lastWinPct[m.packet.player] = m.packet.winPct;
  const prefix = replay.moves.slice(0, at);
  let count = 0;
  const out = playOut({
    state,
    levels: [replay.players[0].bot, replay.players[1].bot],
    rng: mulberry32(args.seed),
    lastWinPct,
    forced: { move, candidates },
    onMove: args.onMove ? (m) => args.onMove!(m, prefix.length + count++) : undefined,
  });
  const moves = [...prefix, ...out.moves];
  return {
    ...replay,
    id: branchId(replay.id, at, args.notation),
    seed: args.seed,
    moves,
    result: out.result,
    keyMoments: moves.filter((m) => m.packet.keyMoment).map((m) => m.packet.ply),
  };
}

export { BOT_LEVELS };

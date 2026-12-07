import { BOT_LEVELS, mctsSearch, type BotLevel } from "../../bots/mcts";
import { mulberry32 } from "../../core/rng";
import type { GameResult } from "../../core/game";
import {
  applyMove,
  checkersEngine,
  initialState,
  PLAYER_NAMES,
  type CheckersMove,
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
  const rng = mulberry32(seed);
  let state = initialState(options);
  const played: Array<{ move: CheckersMove; packet: FactPacket }> = [];
  const lastWinPct = [50, 50];
  let result: GameResult | null = null;
  while (!(result = checkersEngine.result(state))) {
    const level = state.toMove === 0 ? args.dark : args.light;
    const search = mctsSearch(checkersEngine, state, level, rng);
    const move: CheckersMove = search.move;
    const packet = buildFactPacket(state, move, search, lastWinPct[state.toMove]);
    played.push({ move, packet });
    lastWinPct[state.toMove] = packet.winPct;
    state = applyMove(state, move);
    args.onMove?.(state.ply);
  }
  attachReactions(played.map((p) => p.packet));
  const moves: ReplayMove[] = played.map(({ move, packet }) => {
    const text = explainMove(packet);
    const problems = [text.what, text.why, text.smart ?? ""].flatMap((t) => checkTextAgainstPacket(t, packet));
    if (problems.length) throw new Error(`Explanation failed the fact check: ${problems.join("; ")}`);
    return { from: move.from, path: move.path, captures: move.captures, promotes: move.promotes, packet, text };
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
    moves,
    result,
    keyMoments: moves.filter((m) => m.packet.keyMoment).map((m) => m.packet.ply),
  };
}

export { BOT_LEVELS };

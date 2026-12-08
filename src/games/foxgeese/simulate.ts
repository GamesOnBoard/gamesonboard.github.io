import type { BotLevel } from "../../bots/mcts";
import { alphaBetaSearch, type AlphaBetaLevel } from "../../bots/alphabeta";
import { mulberry32 } from "../../core/rng";
import { attachReactions, type MoveText, type ReplayOf } from "../../core/packet";
import type { GameResult } from "../../core/game";
import { applyMove, captured, initialState, foxGeeseEngine as foxgeeseEngine, PLAYER_NAMES, type FoxGeeseMove, type FoxGeeseState } from "./engine";
import { buildFactPacket, checkTextAgainstPacket, explainMove, type FoxGeesePacket } from "./explain";
import type { FoxGeeseOptions } from "./options";

/** FoxGeese bots look a few moves ahead with alpha-beta search and judge the leaves by the position estimate. */
export const FOXGEESE_LEVELS: Record<string, AlphaBetaLevel> = {
  beginner: { id: "beginner", name: "Beginner bot", iterations: 0, playoutDepth: 0, depth: 1, noise: 0.1 },
  club: { id: "club", name: "Club bot", iterations: 0, playoutDepth: 0, depth: 2, noise: 0.02 },
  expert: { id: "expert", name: "Expert bot", iterations: 0, playoutDepth: 0, depth: 4, noise: 0.004 },
};

export interface FoxGeeseReplayMove extends FoxGeeseMove {
  packet: FoxGeesePacket;
  text: MoveText;
}

export type FoxGeeseReplay = ReplayOf<FoxGeeseOptions, FoxGeeseReplayMove>;

export interface SimulateArgs {
  presetId: string;
  options: FoxGeeseOptions;
  dark: BotLevel;
  light: BotLevel;
  seed: number;
  onMove?: (ply: number) => void;
}

/** Try fox jumps first, so the search cuts off sooner. */
function order(s: FoxGeeseState, m: FoxGeeseMove): number {
  return captured(s, m).length;
}

export function simulateGame(args: SimulateArgs): FoxGeeseReplay {
  const { options, seed } = args;
  const rng = mulberry32(seed);
  let state = initialState(options);
  const played: Array<{ move: FoxGeeseMove; packet: FoxGeesePacket }> = [];
  const lastWinPct = [50, 50];
  // A bot's first estimate is a starting point, not a swing.
  const seen = [false, false];
  let result: GameResult | null = null;
  while (!(result = foxgeeseEngine.result(state))) {
    const level = state.toMove === 0 ? args.dark : args.light;
    const search = alphaBetaSearch(foxgeeseEngine, state, level as AlphaBetaLevel, rng, order);
    const packet = buildFactPacket(state, search.move, search, lastWinPct[state.toMove]);
    if (!seen[state.toMove]) {
      packet.swing = 0;
      seen[state.toMove] = true;
    }
    played.push({ move: search.move, packet });
    lastWinPct[state.toMove] = packet.winPct;
    state = applyMove(state, search.move);
    args.onMove?.(state.ply);
  }
  attachReactions(played.map((p) => p.packet));
  const moves = played.map(({ move, packet }) => {
    const text = explainMove(packet);
    const problems = [text.what, text.why, text.smart ?? ""].flatMap((t) => checkTextAgainstPacket(t, packet));
    if (problems.length) throw new Error(`Explanation failed the fact check: ${problems.join("; ")}`);
    return { path: move.path, packet, text };
  });
  return {
    id: `${args.presetId}-${seed}`,
    game: "foxgeese",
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



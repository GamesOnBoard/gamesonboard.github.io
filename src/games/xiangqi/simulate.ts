import type { BotLevel } from "../../bots/mcts";
import { alphaBetaSearch, type AlphaBetaLevel } from "../../bots/alphabeta";
import { mulberry32 } from "../../core/rng";
import { attachReactions, type MoveText, type ReplayOf } from "../../core/packet";
import type { GameResult } from "../../core/game";
import { applyMove, initialState, kindOf, VALUES, xiangqiEngine, PLAYER_NAMES, type XiangqiMove, type XiangqiState } from "./engine";
import { buildFactPacket, checkTextAgainstPacket, explainMove, type XiangqiPacket } from "./explain";
import type { XiangqiOptions } from "./options";

/** Xiangqi bots look a few moves ahead with alpha-beta search and judge the leaves by the position estimate. */
export const XIANGQI_LEVELS: Record<string, AlphaBetaLevel> = {
  beginner: { id: "beginner", name: "Beginner bot", iterations: 0, playoutDepth: 0, depth: 0, noise: 0.08 },
  club: { id: "club", name: "Club bot", iterations: 0, playoutDepth: 0, depth: 1, noise: 0.01 },
  expert: { id: "expert", name: "Expert bot", iterations: 0, playoutDepth: 0, depth: 3, noise: 0.004 },
};

export interface XiangqiReplayMove extends XiangqiMove {
  packet: XiangqiPacket;
  text: MoveText;
}

export type XiangqiReplay = ReplayOf<XiangqiOptions, XiangqiReplayMove>;

export interface SimulateArgs {
  presetId: string;
  options: XiangqiOptions;
  dark: BotLevel;
  light: BotLevel;
  seed: number;
  onMove?: (ply: number) => void;
}

/** Try captures of valuable pieces first, so the search cuts off sooner. */
function order(s: XiangqiState, m: XiangqiMove): number {
  const t = s.board[m.to];
  return t ? 10 * VALUES[kindOf(t)] + 1 - VALUES[kindOf(s.board[m.from])] / 10 : 0;
}

export function simulateGame(args: SimulateArgs): XiangqiReplay {
  const { options, seed } = args;
  const rng = mulberry32(seed);
  let state = initialState(options);
  const played: Array<{ move: XiangqiMove; packet: XiangqiPacket }> = [];
  const lastWinPct = [50, 50];
  // A bot's first estimate is a starting point, not a swing.
  const seen = [false, false];
  let result: GameResult | null = null;
  while (!(result = xiangqiEngine.result(state))) {
    const level = state.toMove === 0 ? args.dark : args.light;
    const search = alphaBetaSearch(xiangqiEngine, state, level as AlphaBetaLevel, rng, order);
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
    return { from: move.from, to: move.to, packet, text };
  });
  return {
    id: `${args.presetId}-${seed}`,
    game: "xiangqi",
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



import { BOT_LEVELS, mctsSearch, type BotLevel } from "../../bots/mcts";
import { mulberry32 } from "../../core/rng";
import { attachReactions, type MoveText, type ReplayOf } from "../../core/packet";
import type { GameResult } from "../../core/game";
import { applyMove, initialState, reversiEngine, PLAYER_NAMES, type ReversiMove } from "./engine";
import { buildFactPacket, checkTextAgainstPacket, explainMove, type ReversiPacket } from "./explain";
import type { ReversiOptions } from "./options";

export interface ReversiReplayMove extends ReversiMove {
  packet: ReversiPacket;
  text: MoveText;
}

export type ReversiReplay = ReplayOf<ReversiOptions, ReversiReplayMove>;

export interface SimulateArgs {
  presetId: string;
  options: ReversiOptions;
  dark: BotLevel;
  light: BotLevel;
  seed: number;
  onMove?: (ply: number) => void;
}

export function simulateGame(args: SimulateArgs): ReversiReplay {
  const { options, seed } = args;
  const rng = mulberry32(seed);
  let state = initialState(options);
  const played: Array<{ move: ReversiMove; packet: ReversiPacket }> = [];
  const lastWinPct = [50, 50];
  // A bot's first estimate is a starting point, not a swing.
  const seen = [false, false];
  let result: GameResult | null = null;
  while (!(result = reversiEngine.result(state))) {
    const level = state.toMove === 0 ? args.dark : args.light;
    const search = mctsSearch(reversiEngine, state, level, rng);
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
    return { sq: move.sq, packet, text };
  });
  return {
    id: `${args.presetId}-${seed}`,
    game: "reversi",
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

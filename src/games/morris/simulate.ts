import { BOT_LEVELS, mctsSearch, type BotLevel } from "../../bots/mcts";
import { mulberry32 } from "../../core/rng";
import { attachReactions, type MoveText, type ReplayOf } from "../../core/packet";
import type { GameResult } from "../../core/game";
import { applyMove, initialState, morrisEngine, PLAYER_NAMES, type MorrisMove } from "./engine";
import { buildFactPacket, checkTextAgainstPacket, explainMove, type MorrisPacket } from "./explain";
import type { MorrisOptions } from "./options";

export interface MorrisReplayMove extends MorrisMove {
  packet: MorrisPacket;
  text: MoveText;
}

export type MorrisReplay = ReplayOf<MorrisOptions, MorrisReplayMove>;

export interface SimulateArgs {
  presetId: string;
  options: MorrisOptions;
  dark: BotLevel;
  light: BotLevel;
  seed: number;
  onMove?: (ply: number) => void;
}

export function simulateGame(args: SimulateArgs): MorrisReplay {
  const { options, seed } = args;
  const rng = mulberry32(seed);
  let state = initialState(options);
  const played: Array<{ move: MorrisMove; packet: MorrisPacket }> = [];
  const lastWinPct = [50, 50];
  let result: GameResult | null = null;
  while (!(result = morrisEngine.result(state))) {
    const level = state.toMove === 0 ? args.dark : args.light;
    const search = mctsSearch(morrisEngine, state, level, rng);
    const packet = buildFactPacket(state, search.move, search, lastWinPct[state.toMove]);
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
    return { from: move.from, to: move.to, remove: move.remove, packet, text };
  });
  return {
    id: `${args.presetId}-${seed}`,
    game: "morris",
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

import { mulberry32 } from "../../core/rng";
import { attachReactions, type MoveText, type ReplayOf } from "../../core/packet";
import type { GameResult } from "../../core/game";
import type { BotLevel } from "../../bots/mcts";
import { DOMINO_LEVELS, dominoSearch, type DominoLevel } from "./bot";
import { applyMove, gameResult, initialState, PLAYER_NAMES, type DominoMove } from "./engine";
import { buildFactPacket, checkTextAgainstPacket, explainMove, type DominoPacket } from "./explain";
import type { DominoOptions } from "./options";

export interface DominoReplayMove {
  move: DominoMove;
  packet: DominoPacket;
  text: MoveText;
}

export type DominoReplay = ReplayOf<DominoOptions, DominoReplayMove>;

export interface SimulateArgs {
  presetId: string;
  options: DominoOptions;
  dark: BotLevel;
  light: BotLevel;
  seed: number;
  onMove?: (ply: number) => void;
}

export function simulateGame(args: SimulateArgs): DominoReplay {
  const { options, seed } = args;
  const think = mulberry32(seed ^ 0x2545f491);
  let state = initialState(options, seed);
  const played: Array<{ move: DominoMove; packet: DominoPacket }> = [];
  const lastWinPct = [50, 50];
  const seen = [false, false];
  let result: GameResult | null = null;
  while (!(result = gameResult(state))) {
    const level = (state.toMove === 0 ? args.dark : args.light) as DominoLevel;
    const search = dominoSearch(state, level, think);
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
    return { move, packet, text };
  });
  return {
    id: `${args.presetId}-${seed}`,
    game: "dominoes",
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

export { DOMINO_LEVELS };

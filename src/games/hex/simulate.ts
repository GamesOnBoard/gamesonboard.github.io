import { mctsSearch, type BotLevel } from "../../bots/mcts";
import { mulberry32 } from "../../core/rng";
import { attachReactions, type MoveText, type ReplayOf } from "../../core/packet";
import type { GameResult } from "../../core/game";
import { applyMove, hexEngine, initialState, PLAYER_NAMES, type HexMove } from "./engine";
import { buildFactPacket, checkTextAgainstPacket, explainMove, type HexPacket } from "./explain";
import type { HexOptions } from "./options";

/** Hex bots score leaves with the shortest-path estimate instead of random playouts. */
export const HEX_LEVELS: Record<string, BotLevel> = {
  beginner: { id: "beginner", name: "Beginner bot", iterations: 40, playoutDepth: 0 },
  club: { id: "club", name: "Club bot", iterations: 600, playoutDepth: 0 },
  expert: { id: "expert", name: "Expert bot", iterations: 3000, playoutDepth: 0 },
};

export interface HexReplayMove extends HexMove {
  packet: HexPacket;
  text: MoveText;
}

export type HexReplay = ReplayOf<HexOptions, HexReplayMove>;

export interface SimulateArgs {
  presetId: string;
  options: HexOptions;
  dark: BotLevel;
  light: BotLevel;
  seed: number;
  onMove?: (ply: number) => void;
}

export function simulateGame(args: SimulateArgs): HexReplay {
  const { options, seed } = args;
  const rng = mulberry32(seed);
  let state = initialState(options);
  const played: Array<{ move: HexMove; packet: HexPacket }> = [];
  const lastWinPct = [50, 50];
  const seen = [false, false];
  let result: GameResult | null = null;
  while (!(result = hexEngine.result(state))) {
    const level = state.toMove === 0 ? args.dark : args.light;
    const search = mctsSearch(hexEngine, state, level, rng);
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
    return { cell: move.cell, swap: move.swap, packet, text };
  });
  return {
    id: `${args.presetId}-${seed}`,
    game: "hex",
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

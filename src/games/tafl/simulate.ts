import type { BotLevel } from "../../bots/mcts";
import { alphaBetaSearch, type AlphaBetaLevel } from "../../bots/alphabeta";
import { mulberry32 } from "../../core/rng";
import { attachReactions, type MoveText, type ReplayOf } from "../../core/packet";
import type { GameResult } from "../../core/game";
import { applyMove, capturesBy, initialState, taflEngine, PLAYER_NAMES, type TaflMove, type TaflState } from "./engine";
import { buildFactPacket, checkTextAgainstPacket, explainMove, type TaflPacket } from "./explain";
import type { TaflOptions } from "./options";

/** Tafl bots look a few moves ahead with alpha-beta search and judge the leaves by the position estimate. */
export const TAFL_LEVELS: Record<string, AlphaBetaLevel> = {
  beginner: { id: "beginner", name: "Beginner bot", iterations: 0, playoutDepth: 0, depth: 0, noise: 0.08 },
  club: { id: "club", name: "Club bot", iterations: 0, playoutDepth: 0, depth: 1, noise: 0.01 },
  expert: { id: "expert", name: "Expert bot", iterations: 0, playoutDepth: 0, depth: 2, noise: 0.004 },
};

export interface TaflReplayMove extends TaflMove {
  packet: TaflPacket;
  text: MoveText;
}

export type TaflReplay = ReplayOf<TaflOptions, TaflReplayMove>;

export interface SimulateArgs {
  presetId: string;
  options: TaflOptions;
  dark: BotLevel;
  light: BotLevel;
  seed: number;
  onMove?: (ply: number) => void;
}

/** Try captures and king moves first, so the search cuts off sooner. */
function order(s: TaflState, m: TaflMove): number {
  return (s.cells[m.from] === 3 ? 2 : 0) + capturesBy({ ...s, cells: s.cells.map((v, i) => (i === m.to ? s.cells[m.from] : i === m.from ? 0 : v)) as TaflState["cells"] }, m.to, s.toMove).length * 3;
}

export function simulateGame(args: SimulateArgs): TaflReplay {
  const { options, seed } = args;
  const rng = mulberry32(seed);
  let state = initialState(options);
  const played: Array<{ move: TaflMove; packet: TaflPacket }> = [];
  const lastWinPct = [50, 50];
  // A bot's first estimate is a starting point, not a swing.
  const seen = [false, false];
  let result: GameResult | null = null;
  while (!(result = taflEngine.result(state))) {
    const level = state.toMove === 0 ? args.dark : args.light;
    const search = alphaBetaSearch(taflEngine, state, level as AlphaBetaLevel, rng, order);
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
    game: "tafl",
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



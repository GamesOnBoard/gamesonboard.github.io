import { mctsSearch, type BotLevel } from "../../bots/mcts";
import { mulberry32 } from "../../core/rng";
import { attachReactions, type MoveText, type ReplayOf } from "../../core/packet";
import type { GameResult } from "../../core/game";
import { applyMove, initialState, halmaEngine, PLAYER_NAMES, type HalmaMove } from "./engine";
import { buildFactPacket, checkTextAgainstPacket, explainMove, type HalmaPacket } from "./explain";
import type { HalmaOptions } from "./options";

export interface HalmaReplayMove extends HalmaMove {
  packet: HalmaPacket;
  text: MoveText;
}

export type HalmaReplay = ReplayOf<HalmaOptions, HalmaReplayMove>;

export interface SimulateArgs {
  presetId: string;
  options: HalmaOptions;
  dark: BotLevel;
  light: BotLevel;
  seed: number;
  onMove?: (ply: number) => void;
}

export function simulateGame(args: SimulateArgs): HalmaReplay {
  const { options, seed } = args;
  const rng = mulberry32(seed);
  let state = initialState(options);
  const played: Array<{ move: HalmaMove; packet: HalmaPacket }> = [];
  const lastWinPct = [50, 50];
  // A bot's first estimate is a starting point, not a swing.
  const seen = [false, false];
  let result: GameResult | null = null;
  while (!(result = halmaEngine.result(state))) {
    const level = state.toMove === 0 ? args.dark : args.light;
    const search = mctsSearch(halmaEngine, state, level, rng);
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
    return { from: move.from, to: move.to, path: move.path, packet, text };
  });
  return {
    id: `${args.presetId}-${seed}`,
    game: "halma",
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

/** Smaller budgets than the shared levels: every playout step generates all hop chains. Guesses, to tune. */
export const BOT_LEVELS: Record<string, BotLevel> = {
  beginner: { id: "beginner", name: "Beginner bot", iterations: 40, playoutDepth: 8 },
  club: { id: "club", name: "Club bot", iterations: 250, playoutDepth: 10 },
  expert: { id: "expert", name: "Expert bot", iterations: 900, playoutDepth: 12 },
};

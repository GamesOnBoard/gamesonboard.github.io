import { moveOf, playSeed, runTurns, steer, type BranchPlan } from "../../core/runner";
import type { BotLevel } from "../../bots/mcts";
import { GOMOKU_LEVELS as BOT_LEVELS, gomokuSearch, type GomokuLevel } from "./bot";
import { mulberry32 } from "../../core/rng";
import { attachReactions, type MoveText, type ReplayOf } from "../../core/packet";
import type { GameResult } from "../../core/game";
import { applyMove, initialState, gomokuEngine, PLAYER_NAMES, type GomokuMove, moveNotation, type GomokuState } from "./engine";
import { buildFactPacket, checkTextAgainstPacket, explainMove, whyNot, insightFacts, type GomokuPacket } from "./explain";
import type { GomokuOptions } from "./options";

export interface GomokuReplayMove extends GomokuMove {
  packet: GomokuPacket;
  text: MoveText;
}

export type GomokuReplay = ReplayOf<GomokuOptions, GomokuReplayMove>;

export interface SimulateArgs {
  presetId: string;
  options: GomokuOptions;
  dark: BotLevel;
  light: BotLevel;
  seed: number;
  onMove?: (ply: number) => void;
  /** Play a what-if line: keep the recorded moves before the pick (seed must be the recorded game's). */
  branch?: BranchPlan<GomokuReplayMove>;
  /** Each move once its text is final. */
  onRecord?: (move: GomokuReplayMove, index: number) => void;
}

export function simulateGame(args: SimulateArgs): GomokuReplay {
  const { options, seed } = args;
  const rng = mulberry32(playSeed(seed, args.branch));
  const start = initialState(options);
  const lastWinPct = [50, 50];
  // A bot's first estimate is a starting point, not a swing.
  const seen = [false, false];

  const { moves, result } = runTurns<GomokuState, GomokuMove, GomokuPacket, GomokuReplayMove>({
    state: start,
    branch: args.branch,
    over: (s) => gomokuEngine.result(s),
    apply: (s, m) => applyMove(s, m),
    turn: (state, rec, pick) => {
      const level = state.toMove === 0 ? args.dark : args.light;
      let move: GomokuMove;
      let packet: GomokuPacket;
      if (rec) {
        move = moveOf<GomokuMove>(rec);
        packet = { ...rec.packet };
      } else {
        const search = steer(gomokuSearch(state, level as GomokuLevel, rng), pick, (m) => moveNotation(state, m));
        move = search.move;
        packet = buildFactPacket(state, move, search, lastWinPct[state.toMove]);
      }
      if (!seen[state.toMove]) {
        packet.swing = 0;
        seen[state.toMove] = true;
      }
      lastWinPct[state.toMove] = packet.winPct;
      return { move, packet, before: state };
    },
    react: (ps) => attachReactions(ps),
    enrich: (s, m) => insightFacts(s, m),
    whyNot: (s, m, alt) => whyNot(s, m, alt),
    record: (move, packet) => {
      const text = explainMove(packet);
      const problems = [text.what, text.insight ?? "", text.why, text.smart ?? ""].flatMap((t) => checkTextAgainstPacket(t, packet));
      if (problems.length) throw new Error(`Explanation failed the fact check: ${problems.join("; ")}`);
      return { pt: move.pt, packet, text };
    },
    onPly: (s) => args.onMove?.(s.ply),
    onMove: args.onRecord,
  });
  return {
    id: `${args.presetId}-${seed}`,
    game: "gomoku",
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

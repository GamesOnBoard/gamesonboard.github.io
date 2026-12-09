import { moveOf, playSeed, runTurns, steer, type BranchPlan } from "../../core/runner";
import { BOT_LEVELS, mctsSearch, type BotLevel } from "../../bots/mcts";
import { mulberry32 } from "../../core/rng";
import { attachReactions, type MoveText, type ReplayOf } from "../../core/packet";
import type { GameResult } from "../../core/game";
import { applyMove, initialState, reversiEngine, PLAYER_NAMES, type ReversiMove, moveNotation, type ReversiState } from "./engine";
import { buildFactPacket, checkTextAgainstPacket, explainMove, whyNot, insightFacts, type ReversiPacket } from "./explain";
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
  /** Play a what-if line: keep the recorded moves before the pick (seed must be the recorded game's). */
  branch?: BranchPlan<ReversiReplayMove>;
  /** Each move once its text is final. */
  onRecord?: (move: ReversiReplayMove, index: number) => void;
}

export function simulateGame(args: SimulateArgs): ReversiReplay {
  const { options, seed } = args;
  const rng = mulberry32(playSeed(seed, args.branch));
  const start = initialState(options);
  const lastWinPct = [50, 50];
  // A bot's first estimate is a starting point, not a swing.
  const seen = [false, false];

  const { moves, result } = runTurns<ReversiState, ReversiMove, ReversiPacket, ReversiReplayMove>({
    state: start,
    branch: args.branch,
    over: (s) => reversiEngine.result(s),
    apply: (s, m) => applyMove(s, m),
    turn: (state, rec, pick) => {
      const level = state.toMove === 0 ? args.dark : args.light;
      let move: ReversiMove;
      let packet: ReversiPacket;
      if (rec) {
        move = moveOf<ReversiMove>(rec);
        packet = { ...rec.packet };
      } else {
        const search = steer(mctsSearch(reversiEngine, state, level, rng), pick, (m) => moveNotation(state, m));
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
      return { sq: move.sq, packet, text };
    },
    onPly: (s) => args.onMove?.(s.ply),
    onMove: args.onRecord,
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

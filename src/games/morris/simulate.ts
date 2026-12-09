import { moveOf, playSeed, runTurns, steer, type BranchPlan } from "../../core/runner";
import { BOT_LEVELS, mctsSearch, type BotLevel } from "../../bots/mcts";
import { mulberry32 } from "../../core/rng";
import { attachReactions, type MoveText, type ReplayOf } from "../../core/packet";
import type { GameResult } from "../../core/game";
import { applyMove, initialState, morrisEngine, PLAYER_NAMES, type MorrisMove, moveNotation, type MorrisState } from "./engine";
import { buildFactPacket, checkTextAgainstPacket, explainMove, whyNot, insightFacts, type MorrisPacket } from "./explain";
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
  /** Play a what-if line: keep the recorded moves before the pick (seed must be the recorded game's). */
  branch?: BranchPlan<MorrisReplayMove>;
  /** Each move once its text is final. */
  onRecord?: (move: MorrisReplayMove, index: number) => void;
}

export function simulateGame(args: SimulateArgs): MorrisReplay {
  const { options, seed } = args;
  const rng = mulberry32(playSeed(seed, args.branch));
  const start = initialState(options);
  const lastWinPct = [50, 50];

  const { moves, result } = runTurns<MorrisState, MorrisMove, MorrisPacket, MorrisReplayMove>({
    state: start,
    branch: args.branch,
    over: (s) => morrisEngine.result(s),
    apply: (s, m) => applyMove(s, m),
    turn: (state, rec, pick) => {
      const level = state.toMove === 0 ? args.dark : args.light;
      let move: MorrisMove;
      let packet: MorrisPacket;
      if (rec) {
        move = moveOf<MorrisMove>(rec);
        packet = { ...rec.packet };
      } else {
        const search = steer(mctsSearch(morrisEngine, state, level, rng), pick, (m) => moveNotation(m));
        move = search.move;
        packet = buildFactPacket(state, move, search, lastWinPct[state.toMove]);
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
      return { from: move.from, to: move.to, remove: move.remove, packet, text };
    },
    onPly: (s) => args.onMove?.(s.ply),
    onMove: args.onRecord,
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

import { moveOf, playSeed, runTurns, steer, type BranchPlan } from "../../core/runner";
import type { BotLevel } from "../../bots/mcts";
import { alphaBetaSearch, type AlphaBetaLevel } from "../../bots/alphabeta";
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
        const search = steer(alphaBetaSearch(morrisEngine, state, level as AlphaBetaLevel, rng, HOOKS), pick, (m) => moveNotation(m));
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

/** The bots look several moves ahead for both sides with alpha-beta search, following every mill to the end, and judge the positions they reach by pieces, mill threats and mobility. */
export const BOT_LEVELS: Record<string, AlphaBetaLevel> = {
  beginner: { id: "beginner", name: "Beginner bot", iterations: 0, playoutDepth: 0, depth: 1, noise: 0.05 },
  club: { id: "club", name: "Club bot", iterations: 0, playoutDepth: 0, depth: 3, noise: 0.005, nodes: 20000, quiesce: 2 },
  expert: { id: "expert", name: "Expert bot", iterations: 0, playoutDepth: 0, depth: 10, noise: 0, nodes: 200000, quiesce: 4 },
};

export const HOOKS = { order: (_s: MorrisState, m: MorrisMove) => (m.remove >= 0 ? 1 : 0), noisy: (_s: MorrisState, m: MorrisMove) => m.remove >= 0, key: (s: MorrisState) => s.board.join("") + s.inHand.join(",") + s.toMove };

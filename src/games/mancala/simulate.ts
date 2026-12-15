import { moveOf, playSeed, runTurns, steer, type BranchPlan } from "../../core/runner";
import type { BotLevel } from "../../bots/mcts";
import { alphaBetaSearch, type AlphaBetaLevel } from "../../bots/alphabeta";
import { mulberry32 } from "../../core/rng";
import { attachReactions, type MoveText, type ReplayOf } from "../../core/packet";
import type { GameResult } from "../../core/game";
import { applyMove, initialState, mancalaEngine, PLAYER_NAMES, type MancalaMove, moveNotation, type MancalaState } from "./engine";
import { buildFactPacket, checkTextAgainstPacket, explainMove, whyNot, insightFacts, type MancalaPacket } from "./explain";
import type { MancalaOptions } from "./options";

export interface MancalaReplayMove extends MancalaMove {
  packet: MancalaPacket;
  text: MoveText;
}

export type MancalaReplay = ReplayOf<MancalaOptions, MancalaReplayMove>;

export interface SimulateArgs {
  presetId: string;
  options: MancalaOptions;
  dark: BotLevel;
  light: BotLevel;
  seed: number;
  onMove?: (ply: number) => void;
  /** Play a what-if line: keep the recorded moves before the pick (seed must be the recorded game's). */
  branch?: BranchPlan<MancalaReplayMove>;
  /** Each move once its text is final. */
  onRecord?: (move: MancalaReplayMove, index: number) => void;
}

export function simulateGame(args: SimulateArgs): MancalaReplay {
  const { options, seed } = args;
  const rng = mulberry32(playSeed(seed, args.branch));
  const start = initialState(options);
  const lastWinPct = [50, 50];
  // A bot's first estimate is a starting point, not a swing.
  const seen = [false, false];

  const { moves, result } = runTurns<MancalaState, MancalaMove, MancalaPacket, MancalaReplayMove>({
    state: start,
    branch: args.branch,
    over: (s) => mancalaEngine.result(s),
    apply: (s, m) => applyMove(s, m),
    turn: (state, rec, pick) => {
      const level = state.toMove === 0 ? args.dark : args.light;
      let move: MancalaMove;
      let packet: MancalaPacket;
      if (rec) {
        move = moveOf<MancalaMove>(rec);
        packet = { ...rec.packet };
      } else {
        const search = steer(alphaBetaSearch(mancalaEngine, state, level as AlphaBetaLevel, rng, HOOKS), pick, (m) => moveNotation(m));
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
      return { pit: move.pit, packet, text };
    },
    onPly: (s) => args.onMove?.(s.ply),
    onMove: args.onRecord,
  });
  return {
    id: `${args.presetId}-${seed}`,
    game: "mancala",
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

/** The bots look many sowings ahead for both sides with alpha-beta search and judge the positions they reach by the seeds in each store and on each side. */
export const BOT_LEVELS: Record<string, AlphaBetaLevel> = {
  beginner: { id: "beginner", name: "Beginner bot", iterations: 0, playoutDepth: 0, depth: 1, noise: 0.05 },
  club: { id: "club", name: "Club bot", iterations: 0, playoutDepth: 0, depth: 4, noise: 0.005, nodes: 20000 },
  expert: { id: "expert", name: "Expert bot", iterations: 0, playoutDepth: 0, depth: 14, noise: 0, nodes: 300000 },
};

export const HOOKS = { key: (s: MancalaState) => s.pits.join(",") + "/" + s.toMove };

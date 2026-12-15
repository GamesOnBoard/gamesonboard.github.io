import { moveOf, playSeed, runTurns, steer, type BranchPlan } from "../../core/runner";
import type { BotLevel } from "../../bots/mcts";
import { alphaBetaSearch, type AlphaBetaLevel } from "../../bots/alphabeta";
import { mulberry32 } from "../../core/rng";
import { attachReactions, type MoveText, type ReplayOf } from "../../core/packet";
import type { GameResult } from "../../core/game";
import { applyMove, captured, initialState, foxGeeseEngine as foxgeeseEngine, PLAYER_NAMES, type FoxGeeseMove, type FoxGeeseState, moveNotation } from "./engine";
import { buildFactPacket, checkTextAgainstPacket, explainMove, whyNot, insightFacts, type FoxGeesePacket } from "./explain";
import type { FoxGeeseOptions } from "./options";

/** FoxGeese bots look a few moves ahead with alpha-beta search and judge the leaves by the position estimate. */
export const FOXGEESE_LEVELS: Record<string, AlphaBetaLevel> = {
  beginner: { id: "beginner", name: "Beginner bot", iterations: 0, playoutDepth: 0, depth: 1, noise: 0.1 },
  club: { id: "club", name: "Club bot", iterations: 0, playoutDepth: 0, depth: 3, noise: 0.02, nodes: 30000, quiesce: 4 },
  expert: { id: "expert", name: "Expert bot", iterations: 0, playoutDepth: 0, depth: 10, noise: 0, nodes: 200000, quiesce: 6 },
};

export interface FoxGeeseReplayMove extends FoxGeeseMove {
  packet: FoxGeesePacket;
  text: MoveText;
}

export type FoxGeeseReplay = ReplayOf<FoxGeeseOptions, FoxGeeseReplayMove>;

export interface SimulateArgs {
  presetId: string;
  options: FoxGeeseOptions;
  dark: BotLevel;
  light: BotLevel;
  seed: number;
  onMove?: (ply: number) => void;
  /** Play a what-if line: keep the recorded moves before the pick (seed must be the recorded game's). */
  branch?: BranchPlan<FoxGeeseReplayMove>;
  /** Each move once its text is final. */
  onRecord?: (move: FoxGeeseReplayMove, index: number) => void;
}

/** Try fox jumps first, so the search cuts off sooner. */
function order(s: FoxGeeseState, m: FoxGeeseMove): number {
  return captured(s, m).length;
}

/** Search hooks: captures are followed past the horizon; positions are cached by key. */
const HOOKS = { order, noisy: (s: FoxGeeseState, m: FoxGeeseMove) => order(s, m) > 0, key: (s: FoxGeeseState) => s.keys[s.keys.length - 1] };

export function simulateGame(args: SimulateArgs): FoxGeeseReplay {
  const { options, seed } = args;
  const rng = mulberry32(playSeed(seed, args.branch));
  const start = initialState(options);
  const lastWinPct = [50, 50];
  // A bot's first estimate is a starting point, not a swing.
  const seen = [false, false];

  const { moves, result } = runTurns<FoxGeeseState, FoxGeeseMove, FoxGeesePacket, FoxGeeseReplayMove>({
    state: start,
    branch: args.branch,
    over: (s) => foxgeeseEngine.result(s),
    apply: (s, m) => applyMove(s, m),
    turn: (state, rec, pick) => {
      const level = state.toMove === 0 ? args.dark : args.light;
      let move: FoxGeeseMove;
      let packet: FoxGeesePacket;
      if (rec) {
        move = moveOf<FoxGeeseMove>(rec);
        packet = { ...rec.packet };
      } else {
        const search = steer(alphaBetaSearch(foxgeeseEngine, state, level as AlphaBetaLevel, rng, HOOKS), pick, (m) => moveNotation(state, m));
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
      return { path: move.path, packet, text };
    },
    onPly: (s) => args.onMove?.(s.ply),
    onMove: args.onRecord,
  });
  return {
    id: `${args.presetId}-${seed}`,
    game: "foxgeese",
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



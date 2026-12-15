import { moveOf, playSeed, runTurns, steer, type BranchPlan } from "../../core/runner";
import type { BotLevel } from "../../bots/mcts";
import { alphaBetaSearch, type AlphaBetaLevel } from "../../bots/alphabeta";
import { mulberry32 } from "../../core/rng";
import { attachReactions, type MoveText, type ReplayOf } from "../../core/packet";
import type { GameResult } from "../../core/game";
import { applyMove, initialState, kindOf, VALUES, xiangqiEngine, PLAYER_NAMES, type XiangqiMove, type XiangqiState, moveNotation } from "./engine";
import { buildFactPacket, checkTextAgainstPacket, explainMove, insightFacts, whyNot, type XiangqiPacket } from "./explain";
import type { XiangqiOptions } from "./options";

/** Xiangqi bots look a few moves ahead with alpha-beta search and judge the leaves by the position estimate. */
export const XIANGQI_LEVELS: Record<string, AlphaBetaLevel> = {
  beginner: { id: "beginner", name: "Beginner bot", iterations: 0, playoutDepth: 0, depth: 1, noise: 0.06, quiesce: 2 },
  club: { id: "club", name: "Club bot", iterations: 0, playoutDepth: 0, depth: 4, noise: 0.01, nodes: 30000, quiesce: 6 },
  expert: { id: "expert", name: "Expert bot", iterations: 0, playoutDepth: 0, depth: 8, noise: 0, nodes: 200000, quiesce: 8 },
};

export interface XiangqiReplayMove extends XiangqiMove {
  packet: XiangqiPacket;
  text: MoveText;
}

export type XiangqiReplay = ReplayOf<XiangqiOptions, XiangqiReplayMove>;

export interface SimulateArgs {
  presetId: string;
  options: XiangqiOptions;
  dark: BotLevel;
  light: BotLevel;
  seed: number;
  onMove?: (ply: number) => void;
  /** Play a what-if line: keep the recorded moves before the pick (seed must be the recorded game's). */
  branch?: BranchPlan<XiangqiReplayMove>;
  /** Each move once its text is final. */
  onRecord?: (move: XiangqiReplayMove, index: number) => void;
}

/** Try captures of valuable pieces first, so the search cuts off sooner. */
function order(s: XiangqiState, m: XiangqiMove): number {
  const t = s.board[m.to];
  return t ? 10 * VALUES[kindOf(t)] + 1 - VALUES[kindOf(s.board[m.from])] / 10 : 0;
}

/** Search hooks: captures are followed past the horizon; positions are cached by key. */
const HOOKS = { order, noisy: (s: XiangqiState, m: XiangqiMove) => s.board[m.to] !== 0, key: (s: XiangqiState) => s.board.join(",") + s.toMove };

export function simulateGame(args: SimulateArgs): XiangqiReplay {
  const { options, seed } = args;
  const rng = mulberry32(playSeed(seed, args.branch));
  const start = initialState(options);
  const lastWinPct = [50, 50];
  // A bot's first estimate is a starting point, not a swing.
  const seen = [false, false];

  const { moves, result } = runTurns<XiangqiState, XiangqiMove, XiangqiPacket, XiangqiReplayMove>({
    state: start,
    branch: args.branch,
    over: (s) => xiangqiEngine.result(s),
    apply: (s, m) => applyMove(s, m),
    turn: (state, rec, pick) => {
      const level = state.toMove === 0 ? args.dark : args.light;
      let move: XiangqiMove;
      let packet: XiangqiPacket;
      if (rec) {
        move = moveOf<XiangqiMove>(rec);
        packet = { ...rec.packet };
      } else {
        const search = steer(alphaBetaSearch(xiangqiEngine, state, level as AlphaBetaLevel, rng, HOOKS), pick, (m) => moveNotation(state, m));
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
      return { from: move.from, to: move.to, packet, text };
    },
    onPly: (s) => args.onMove?.(s.ply),
    onMove: args.onRecord,
  });
  return {
    id: `${args.presetId}-${seed}`,
    game: "xiangqi",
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



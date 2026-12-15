import { moveOf, playSeed, runTurns, steer, type BranchPlan } from "../../core/runner";
import type { BotLevel } from "../../bots/mcts";
import { alphaBetaSearch, type AlphaBetaLevel } from "../../bots/alphabeta";
import { mulberry32 } from "../../core/rng";
import { attachReactions, type MoveText, type ReplayOf } from "../../core/packet";
import type { GameResult } from "../../core/game";
import { applyMove, initialState, isCapture, kindOf, VALUES, chessEngine, PLAYER_NAMES, type ChessMove, type ChessState, moveNotation } from "./engine";
import { buildFactPacket, checkTextAgainstPacket, explainMove, insightFacts, whyNot, type ChessPacket } from "./explain";
import type { ChessOptions } from "./options";

/** Chess bots look a few moves ahead with alpha-beta search and judge the leaves by the position estimate. */
export const CHESS_LEVELS: Record<string, AlphaBetaLevel> = {
  beginner: { id: "beginner", name: "Beginner bot", iterations: 0, playoutDepth: 0, depth: 1, noise: 0.06, quiesce: 2 },
  club: { id: "club", name: "Club bot", iterations: 0, playoutDepth: 0, depth: 4, noise: 0.01, nodes: 40000, quiesce: 6 },
  expert: { id: "expert", name: "Expert bot", iterations: 0, playoutDepth: 0, depth: 8, noise: 0, nodes: 300000, quiesce: 8 },
};

export interface ChessReplayMove extends ChessMove {
  packet: ChessPacket;
  text: MoveText;
}

export type ChessReplay = ReplayOf<ChessOptions, ChessReplayMove>;

export interface SimulateArgs {
  presetId: string;
  options: ChessOptions;
  dark: BotLevel;
  light: BotLevel;
  seed: number;
  onMove?: (ply: number) => void;
  /** Play a what-if line: keep the recorded moves before the pick (seed must be the recorded game's). */
  branch?: BranchPlan<ChessReplayMove>;
  /** Each move once its text is final. */
  onRecord?: (move: ChessReplayMove, index: number) => void;
}

/** Try captures of valuable pieces with cheap ones first, then promotions, so the search cuts off sooner. */
function order(s: ChessState, m: ChessMove): number {
  const cap = isCapture(s, m) ? 10 * (VALUES[kindOf(s.board[m.to])] || 1) + 1 - VALUES[kindOf(s.board[m.from])] / 10 : 0;
  return cap + (m.promo ? 50 : 0);
}

/** Search hooks: captures and promotions are followed past the horizon; positions repeat by key. */
export const HOOKS = { order, noisy: (s: ChessState, m: ChessMove) => isCapture(s, m) || m.promo > 0, key: (s: ChessState) => s.keys[s.keys.length - 1] + s.quiet };

export function simulateGame(args: SimulateArgs): ChessReplay {
  const { options, seed } = args;
  const rng = mulberry32(playSeed(seed, args.branch));
  const start = initialState(options);
  const lastWinPct = [50, 50];
  // A bot's first estimate is a starting point, not a swing.
  const seen = [false, false];

  const { moves, result } = runTurns<ChessState, ChessMove, ChessPacket, ChessReplayMove>({
    state: start,
    branch: args.branch,
    over: (s) => chessEngine.result(s),
    apply: (s, m) => applyMove(s, m),
    turn: (state, rec, pick) => {
      const level = state.toMove === 0 ? args.dark : args.light;
      let move: ChessMove;
      let packet: ChessPacket;
      if (rec) {
        move = moveOf<ChessMove>(rec);
        packet = { ...rec.packet };
      } else {
        const search = steer(alphaBetaSearch(chessEngine, state, level as AlphaBetaLevel, rng, HOOKS), pick, (m) => moveNotation(state, m));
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
      return { from: move.from, to: move.to, promo: move.promo, packet, text };
    },
    onPly: (s) => args.onMove?.(s.ply),
    onMove: args.onRecord,
  });
  return {
    id: `${args.presetId}-${seed}`,
    game: "chess",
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



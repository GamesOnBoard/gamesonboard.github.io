import { moveOf, playSeed, runTurns, steer, type BranchPlan } from "../../core/runner";
import type { BotLevel } from "../../bots/mcts";
import { alphaBetaSearch, type AlphaBetaLevel } from "../../bots/alphabeta";
import { mulberry32 } from "../../core/rng";
import { attachReactions, type MoveText, type ReplayOf } from "../../core/packet";
import type { GameResult } from "../../core/game";
import { applyMove, initialState, kindOf, VALUES, shogiEngine, PLAYER_NAMES, type ShogiMove, type ShogiState, moveNotation } from "./engine";
import { buildFactPacket, checkTextAgainstPacket, explainMove, insightFacts, whyNot, type ShogiPacket } from "./explain";
import type { ShogiOptions } from "./options";

/** Shogi bots look a few moves ahead with alpha-beta search and judge the leaves by the position estimate. */
export const SHOGI_LEVELS: Record<string, AlphaBetaLevel> = {
  beginner: { id: "beginner", name: "Beginner bot", iterations: 0, playoutDepth: 0, depth: 1, noise: 0.08, quiesce: 2 },
  club: { id: "club", name: "Club bot", iterations: 0, playoutDepth: 0, depth: 3, noise: 0.01, nodes: 30000, quiesce: 6 },
  expert: { id: "expert", name: "Expert bot", iterations: 0, playoutDepth: 0, depth: 8, noise: 0, nodes: 200000, quiesce: 8 },
};

export interface ShogiReplayMove extends ShogiMove {
  packet: ShogiPacket;
  text: MoveText;
}

export type ShogiReplay = ReplayOf<ShogiOptions, ShogiReplayMove>;

export interface SimulateArgs {
  presetId: string;
  options: ShogiOptions;
  dark: BotLevel;
  light: BotLevel;
  seed: number;
  onMove?: (ply: number) => void;
  /** Play a what-if line: keep the recorded moves before the pick (seed must be the recorded game's). */
  branch?: BranchPlan<ShogiReplayMove>;
  /** Each move once its text is final. */
  onRecord?: (move: ShogiReplayMove, index: number) => void;
}

/** Try captures of valuable pieces and promotions first, so the search cuts off sooner. */
function order(s: ShogiState, m: ShogiMove): number {
  const t = s.board[m.to];
  return (t ? 10 * VALUES[kindOf(t)] : 0) + (m.promo ? 5 : 0) + (m.from < 0 ? -1 : 0);
}

/** Search hooks: captures are followed past the horizon; positions are cached by key. */
const HOOKS = { order, noisy: (s: ShogiState, m: ShogiMove) => s.board[m.to] !== 0, key: (s: ShogiState) => s.keys[s.keys.length - 1] };

export function simulateGame(args: SimulateArgs): ShogiReplay {
  const { options, seed } = args;
  const rng = mulberry32(playSeed(seed, args.branch));
  const start = initialState(options);
  const lastWinPct = [50, 50];
  // A bot's first estimate is a starting point, not a swing.
  const seen = [false, false];

  const { moves, result } = runTurns<ShogiState, ShogiMove, ShogiPacket, ShogiReplayMove>({
    state: start,
    branch: args.branch,
    over: (s) => shogiEngine.result(s),
    apply: (s, m) => applyMove(s, m),
    turn: (state, rec, pick) => {
      const level = state.toMove === 0 ? args.dark : args.light;
      let move: ShogiMove;
      let packet: ShogiPacket;
      if (rec) {
        move = moveOf<ShogiMove>(rec);
        packet = { ...rec.packet };
      } else {
        const search = steer(alphaBetaSearch(shogiEngine, state, level as AlphaBetaLevel, rng, HOOKS), pick, (m) => moveNotation(state, m));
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
      return { from: move.from, to: move.to, promo: move.promo, drop: move.drop, packet, text };
    },
    onPly: (s) => args.onMove?.(s.ply),
    onMove: args.onRecord,
  });
  return {
    id: `${args.presetId}-${seed}`,
    game: "shogi",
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



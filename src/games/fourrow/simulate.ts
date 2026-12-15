import { moveOf, playSeed, runTurns, steer, type BranchPlan } from "../../core/runner";
import type { BotLevel } from "../../bots/mcts";
import { alphaBetaSearch, type AlphaBetaLevel } from "../../bots/alphabeta";
import { mulberry32 } from "../../core/rng";
import { attachReactions, type MoveText, type ReplayOf } from "../../core/packet";
import type { GameResult } from "../../core/game";
import { applyMove, initialState, fourRowEngine, PLAYER_NAMES, type FourRowMove, moveNotation, type FourRowState } from "./engine";
import { buildFactPacket, checkTextAgainstPacket, explainMove, whyNot, insightFacts, type FourRowPacket } from "./explain";
import type { FourRowOptions } from "./options";

export interface FourRowReplayMove extends FourRowMove {
  packet: FourRowPacket;
  text: MoveText;
}

export type FourRowReplay = ReplayOf<FourRowOptions, FourRowReplayMove>;

export interface SimulateArgs {
  presetId: string;
  options: FourRowOptions;
  dark: BotLevel;
  light: BotLevel;
  seed: number;
  onMove?: (ply: number) => void;
  /** Play a what-if line: keep the recorded moves before the pick (seed must be the recorded game's). */
  branch?: BranchPlan<FourRowReplayMove>;
  /** Each move once its text is final. */
  onRecord?: (move: FourRowReplayMove, index: number) => void;
}

export function simulateGame(args: SimulateArgs): FourRowReplay {
  const { options, seed } = args;
  const rng = mulberry32(playSeed(seed, args.branch));
  const start = initialState(options);
  const lastWinPct = [50, 50];
  // A bot's first estimate is a starting point, not a swing.
  const seen = [false, false];

  const { moves, result } = runTurns<FourRowState, FourRowMove, FourRowPacket, FourRowReplayMove>({
    state: start,
    branch: args.branch,
    over: (s) => fourRowEngine.result(s),
    apply: (s, m) => applyMove(s, m),
    turn: (state, rec, pick) => {
      const level = state.toMove === 0 ? args.dark : args.light;
      let move: FourRowMove;
      let packet: FourRowPacket;
      if (rec) {
        move = moveOf<FourRowMove>(rec);
        packet = { ...rec.packet };
      } else {
        const search = steer(alphaBetaSearch(fourRowEngine, state, level as AlphaBetaLevel, rng, HOOKS), pick, (m) => moveNotation(state, m, state));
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
      return { col: move.col, pop: move.pop, packet, text };
    },
    onPly: (s) => args.onMove?.(s.ply),
    onMove: args.onRecord,
  });
  return {
    id: `${args.presetId}-${seed}`,
    game: "fourrow",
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

/** The bots look many moves ahead for both sides with alpha-beta search and judge the positions they reach by the open lines each side still has. */
export const BOT_LEVELS: Record<string, AlphaBetaLevel> = {
  beginner: { id: "beginner", name: "Beginner bot", iterations: 0, playoutDepth: 0, depth: 2, noise: 0.05 },
  club: { id: "club", name: "Club bot", iterations: 0, playoutDepth: 0, depth: 6, noise: 0.005, nodes: 20000 },
  expert: { id: "expert", name: "Expert bot", iterations: 0, playoutDepth: 0, depth: 16, noise: 0, nodes: 300000 },
};

export const HOOKS = { order: (s: FourRowState, m: FourRowMove) => -Math.abs(m.col - (s.cols - 1) / 2) - (m.pop ? 1 : 0), key: (s: FourRowState) => s.grid.join("") + s.toMove };

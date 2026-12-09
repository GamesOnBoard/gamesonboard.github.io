import { moveOf, playSeed, runTurns, steer, type BranchPlan } from "../../core/runner";
import { mctsSearch, type BotLevel } from "../../bots/mcts";
import { mulberry32 } from "../../core/rng";
import { attachReactions, type MoveText, type ReplayOf } from "../../core/packet";
import type { GameResult } from "../../core/game";
import { applyMove, initialState, halmaEngine, PLAYER_NAMES, type HalmaMove, moveNotation, type HalmaState } from "./engine";
import { buildFactPacket, checkTextAgainstPacket, explainMove, whyNot, insightFacts, type HalmaPacket } from "./explain";
import type { HalmaOptions } from "./options";

export interface HalmaReplayMove extends HalmaMove {
  packet: HalmaPacket;
  text: MoveText;
}

export type HalmaReplay = ReplayOf<HalmaOptions, HalmaReplayMove>;

export interface SimulateArgs {
  presetId: string;
  options: HalmaOptions;
  dark: BotLevel;
  light: BotLevel;
  seed: number;
  onMove?: (ply: number) => void;
  /** Play a what-if line: keep the recorded moves before the pick (seed must be the recorded game's). */
  branch?: BranchPlan<HalmaReplayMove>;
  /** Each move once its text is final. */
  onRecord?: (move: HalmaReplayMove, index: number) => void;
}

export function simulateGame(args: SimulateArgs): HalmaReplay {
  const { options, seed } = args;
  const rng = mulberry32(playSeed(seed, args.branch));
  const start = initialState(options);
  const lastWinPct = [50, 50];
  // A bot's first estimate is a starting point, not a swing.
  const seen = [false, false];

  const { moves, result } = runTurns<HalmaState, HalmaMove, HalmaPacket, HalmaReplayMove>({
    state: start,
    branch: args.branch,
    over: (s) => halmaEngine.result(s),
    apply: (s, m) => applyMove(s, m),
    turn: (state, rec, pick) => {
      const level = state.toMove === 0 ? args.dark : args.light;
      let move: HalmaMove;
      let packet: HalmaPacket;
      if (rec) {
        move = moveOf<HalmaMove>(rec);
        packet = { ...rec.packet };
      } else {
        const search = steer(mctsSearch(halmaEngine, state, level, rng), pick, (m) => moveNotation(m));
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
      return { from: move.from, to: move.to, path: move.path, packet, text };
    },
    onPly: (s) => args.onMove?.(s.ply),
    onMove: args.onRecord,
  });
  return {
    id: `${args.presetId}-${seed}`,
    game: "halma",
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

/** Smaller budgets than the shared levels: every playout step generates all hop chains. Guesses, to tune. */
export const BOT_LEVELS: Record<string, BotLevel> = {
  beginner: { id: "beginner", name: "Beginner bot", iterations: 40, playoutDepth: 8 },
  club: { id: "club", name: "Club bot", iterations: 250, playoutDepth: 10 },
  expert: { id: "expert", name: "Expert bot", iterations: 900, playoutDepth: 12 },
};

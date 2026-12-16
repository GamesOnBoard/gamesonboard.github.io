import { moveOf, playSeed, runTurns, steer, type BranchPlan } from "../../core/runner";
import type { BotLevel } from "../../bots/mcts";
import { DOTS_LEVELS as BOT_LEVELS, dotsSearch, type DotsLevel } from "./bot";
import { mulberry32 } from "../../core/rng";
import { attachReactions, type MoveText, type ReplayOf } from "../../core/packet";
import type { GameResult } from "../../core/game";
import { applyMove, initialState, dotsEngine, PLAYER_NAMES, type DotsMove, lineName, type DotsState } from "./engine";
import { buildFactPacket, checkTextAgainstPacket, explainMove, whyNot, insightFacts, type DotsPacket } from "./explain";
import type { DotsOptions } from "./options";

export interface DotsReplayMove extends DotsMove {
  packet: DotsPacket;
  text: MoveText;
}

export type DotsReplay = ReplayOf<DotsOptions, DotsReplayMove>;

export interface SimulateArgs {
  presetId: string;
  options: DotsOptions;
  dark: BotLevel;
  light: BotLevel;
  seed: number;
  onMove?: (ply: number) => void;
  /** Play a what-if line: keep the recorded moves before the pick (seed must be the recorded game's). */
  branch?: BranchPlan<DotsReplayMove>;
  /** Each move once its text is final. */
  onRecord?: (move: DotsReplayMove, index: number) => void;
}

export function simulateGame(args: SimulateArgs): DotsReplay {
  const { options, seed } = args;
  const rng = mulberry32(playSeed(seed, args.branch));
  const start = initialState(options);
  const lastWinPct = [50, 50];
  // A bot's first estimate is a starting point, not a swing.
  const seen = [false, false];

  const { moves, result } = runTurns<DotsState, DotsMove, DotsPacket, DotsReplayMove>({
    state: start,
    branch: args.branch,
    over: (s) => dotsEngine.result(s),
    apply: (s, m) => applyMove(s, m),
    turn: (state, rec, pick) => {
      const level = state.toMove === 0 ? args.dark : args.light;
      let move: DotsMove;
      let packet: DotsPacket;
      if (rec) {
        move = moveOf<DotsMove>(rec);
        packet = { ...rec.packet };
      } else {
        const search = steer(dotsSearch(state, level as DotsLevel, rng), pick, (m) => lineName(state.n, m.line));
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
      return { line: move.line, packet, text };
    },
    onPly: (s) => args.onMove?.(s.ply),
    onMove: args.onRecord,
  });
  return {
    id: `${args.presetId}-${seed}`,
    game: "dots",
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

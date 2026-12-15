import { moveOf, playSeed, runTurns, steer, type BranchPlan } from "../../core/runner";
import { BOT_LEVELS, mctsSearch, type BotLevel, type SearchResult } from "../../bots/mcts";
import { mulberry32 } from "../../core/rng";
import { attachReactions, type MoveText, type ReplayOf } from "../../core/packet";
import type { GameResult } from "../../core/game";
import { applyMove, initialState, goEngine, PLAYER_NAMES, type GoMove, moveNotation, type GoState } from "./engine";
import { buildFactPacket, checkTextAgainstPacket, explainMove, whyNot, insightFacts, type GoPacket } from "./explain";
import type { GoOptions } from "./options";

export interface GoReplayMove extends GoMove {
  packet: GoPacket;
  text: MoveText;
}

export type GoReplay = ReplayOf<GoOptions, GoReplayMove>;

export interface SimulateArgs {
  presetId: string;
  options: GoOptions;
  dark: BotLevel;
  light: BotLevel;
  seed: number;
  onMove?: (ply: number) => void;
  /** Play a what-if line: keep the recorded moves before the pick (seed must be the recorded game's). */
  branch?: BranchPlan<GoReplayMove>;
  /** Each move once its text is final. */
  onRecord?: (move: GoReplayMove, index: number) => void;
  /**
   * Searches recorded ahead of time by a stronger engine (KataGo, see
   * scripts/go-katago.ts), by ply. Used instead of the built-in bot.
   */
  searchFor?: (state: GoState) => GoSearch;
}

/** A search result, optionally with the engine's estimate of the final score. */
export type GoSearch = SearchResult<GoMove> & {
  /** Estimated final score margin for the mover after the chosen move, komi included (KataGo). */
  lead?: number;
  /** Same, for each candidate by notation. */
  leads?: Record<string, number>;
  /** The engine's own first choice (may differ from `move` in the opening, for variety). */
  best?: GoMove;
};

export function simulateGame(args: SimulateArgs): GoReplay {
  const { options, seed } = args;
  const rng = mulberry32(playSeed(seed, args.branch));
  const start = initialState(options);
  const lastWinPct = [50, 50];
  // A bot's first estimate is a starting point, not a swing.
  const seen = [false, false];

  const { moves, result } = runTurns<GoState, GoMove, GoPacket, GoReplayMove>({
    state: start,
    branch: args.branch,
    over: (s) => goEngine.result(s),
    apply: (s, m) => applyMove(s, m),
    turn: (state, rec, pick) => {
      const level = state.toMove === 0 ? args.dark : args.light;
      let move: GoMove;
      let packet: GoPacket;
      if (rec) {
        move = moveOf<GoMove>(rec);
        packet = { ...rec.packet };
      } else {
        const search = steer<GoSearch>(args.searchFor ? args.searchFor(state) : mctsSearch(goEngine, state, level, rng), pick, (m) => moveNotation(state, m));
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
      return { pt: move.pt, packet, text };
    },
    onPly: (s) => args.onMove?.(s.ply),
    onMove: args.onRecord,
  });
  return {
    id: `${args.presetId}-${seed}`,
    game: "go",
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

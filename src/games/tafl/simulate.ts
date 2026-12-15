import { moveOf, playSeed, runTurns, steer, type BranchPlan } from "../../core/runner";
import type { BotLevel } from "../../bots/mcts";
import { alphaBetaSearch, type AlphaBetaLevel } from "../../bots/alphabeta";
import { mulberry32 } from "../../core/rng";
import { attachReactions, type MoveText, type ReplayOf } from "../../core/packet";
import type { GameResult } from "../../core/game";
import { applyMove, capturesBy, initialState, taflEngine, PLAYER_NAMES, type TaflMove, type TaflState, moveNotation } from "./engine";
import { buildFactPacket, checkTextAgainstPacket, explainMove, whyNot, insightFacts, type TaflPacket } from "./explain";
import type { TaflOptions } from "./options";

/** Tafl bots look a few moves ahead with alpha-beta search and judge the leaves by the position estimate. */
export const TAFL_LEVELS: Record<string, AlphaBetaLevel> = {
  beginner: { id: "beginner", name: "Beginner bot", iterations: 0, playoutDepth: 0, depth: 1, noise: 0.06 },
  club: { id: "club", name: "Club bot", iterations: 0, playoutDepth: 0, depth: 2, noise: 0.01, nodes: 30000, quiesce: 2 },
  expert: { id: "expert", name: "Expert bot", iterations: 0, playoutDepth: 0, depth: 6, noise: 0, nodes: 200000, quiesce: 4 },
};

export interface TaflReplayMove extends TaflMove {
  packet: TaflPacket;
  text: MoveText;
}

export type TaflReplay = ReplayOf<TaflOptions, TaflReplayMove>;

export interface SimulateArgs {
  presetId: string;
  options: TaflOptions;
  dark: BotLevel;
  light: BotLevel;
  seed: number;
  onMove?: (ply: number) => void;
  /** Play a what-if line: keep the recorded moves before the pick (seed must be the recorded game's). */
  branch?: BranchPlan<TaflReplayMove>;
  /** Each move once its text is final. */
  onRecord?: (move: TaflReplayMove, index: number) => void;
}

/** Try captures and king moves first, so the search cuts off sooner. */
function order(s: TaflState, m: TaflMove): number {
  return (s.cells[m.from] === 3 ? 2 : 0) + capturesBy({ ...s, cells: s.cells.map((v, i) => (i === m.to ? s.cells[m.from] : i === m.from ? 0 : v)) as TaflState["cells"] }, m.to, s.toMove).length * 3;
}

/** Search hooks: captures are followed past the horizon; positions are cached by key. */
const HOOKS = { order, noisy: (s: TaflState, m: TaflMove) => order(s, m) >= 3, key: (s: TaflState) => s.keys[s.keys.length - 1] };

export function simulateGame(args: SimulateArgs): TaflReplay {
  const { options, seed } = args;
  const rng = mulberry32(playSeed(seed, args.branch));
  const start = initialState(options);
  const lastWinPct = [50, 50];
  // A bot's first estimate is a starting point, not a swing.
  const seen = [false, false];

  const { moves, result } = runTurns<TaflState, TaflMove, TaflPacket, TaflReplayMove>({
    state: start,
    branch: args.branch,
    over: (s) => taflEngine.result(s),
    apply: (s, m) => applyMove(s, m),
    turn: (state, rec, pick) => {
      const level = state.toMove === 0 ? args.dark : args.light;
      let move: TaflMove;
      let packet: TaflPacket;
      if (rec) {
        move = moveOf<TaflMove>(rec);
        packet = { ...rec.packet };
      } else {
        const search = steer(alphaBetaSearch(taflEngine, state, level as AlphaBetaLevel, rng, HOOKS), pick, (m) => moveNotation(state, m));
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
    game: "tafl",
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



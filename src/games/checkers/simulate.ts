import { BOT_LEVELS, mctsSearch, type BotLevel } from "../../bots/mcts";
import { mulberry32 } from "../../core/rng";
import { moveOf, playSeed, runTurns, steer, type BranchPlan } from "../../core/runner";
import type { GameResult } from "../../core/game";
import {
  applyMove,
  checkersEngine,
  initialState,
  legalMovesInfo,
  moveNotation,
  PLAYER_NAMES,
  type CheckersMove,
  type CheckersState,
} from "./engine";
import { attachReactions, buildFactPacket, checkTextAgainstPacket, explainMove, insightFacts, whyNot, type FactPacket, type MoveText } from "./explain";
import type { CheckersOptions } from "./options";

export interface ReplayMove {
  from: number;
  path: number[];
  captures: number[];
  promotes: boolean;
  packet: FactPacket;
  text: MoveText;
}

export interface Replay {
  id: string;
  game: "checkers";
  presetId: string;
  options: CheckersOptions;
  seed: number;
  players: [{ side: string; bot: BotLevel }, { side: string; bot: BotLevel }];
  moves: ReplayMove[];
  result: GameResult;
  /** Ply indexes of key moments, for quick jumping in the viewer. */
  keyMoments: number[];
}

export interface SimulateArgs {
  presetId: string;
  options: CheckersOptions;
  dark: BotLevel;
  light: BotLevel;
  seed: number;
  onMove?: (ply: number) => void;
  /** Play a what-if line: keep the recorded moves before the pick (seed must be the recorded game's). */
  branch?: BranchPlan<ReplayMove>;
  /** Each move once its text is final. */
  onRecord?: (move: ReplayMove, index: number) => void;
}

/** Play one bot-vs-bot game and record every move with its explanation. */
export function simulateGame(args: SimulateArgs): Replay {
  const { options, seed } = args;
  const rng = mulberry32(playSeed(seed, args.branch));
  const lastWinPct = [50, 50];
  const { moves, result } = runTurns<CheckersState, CheckersMove, FactPacket, ReplayMove>({
    state: initialState(options),
    branch: args.branch,
    over: (s) => checkersEngine.result(s),
    apply: (s, m) => applyMove(s, m),
    turn: (state, rec, pick) => {
      let move: CheckersMove;
      let packet: FactPacket;
      if (rec) {
        move = moveOf<CheckersMove>(rec);
        packet = { ...rec.packet };
      } else {
        const level = state.toMove === 0 ? args.dark : args.light;
        const n = state.options.boardSize;
        const search = steer(mctsSearch(checkersEngine, state, level, rng), pick, (m) => moveNotation(m, n), () => legalMovesInfo(state).moves);
        move = search.move;
        packet = buildFactPacket(state, move, search, lastWinPct[state.toMove]);
      }
      lastWinPct[state.toMove] = packet.winPct;
      return { move, packet };
    },
    react: (ps) => attachReactions(ps),
    enrich: (s, m) => insightFacts(s, m),
    whyNot: (s, m, alt) => whyNot(s, m, alt),
    record: (move, packet) => {
      const text = explainMove(packet);
      const problems = [text.what, text.insight ?? "", text.why, text.smart ?? ""].flatMap((t) => checkTextAgainstPacket(t, packet));
      if (problems.length) throw new Error(`Explanation failed the fact check: ${problems.join("; ")}`);
      return { from: move.from, path: move.path, captures: move.captures, promotes: move.promotes, packet, text };
    },
    onPly: (s) => args.onMove?.(s.ply),
    onMove: args.onRecord,
  });
  return {
    id: `${args.presetId}-${seed}`,
    game: "checkers",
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

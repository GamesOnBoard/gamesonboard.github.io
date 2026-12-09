import { moveOf, playSeed, runTurns, steer, type BranchPlan } from "../../core/runner";
import { mctsSearch, type BotLevel } from "../../bots/mcts";
import { mulberry32 } from "../../core/rng";
import { attachReactions, type MoveText, type ReplayOf } from "../../core/packet";
import type { GameResult } from "../../core/game";
import { applyMove, hexEngine, initialState, PLAYER_NAMES, type HexMove, moveNotation, type HexState } from "./engine";
import { buildFactPacket, checkTextAgainstPacket, explainMove, whyNot, insightFacts, type HexPacket } from "./explain";
import type { HexOptions } from "./options";

/** Hex bots score leaves with the shortest-path estimate instead of random playouts. */
export const HEX_LEVELS: Record<string, BotLevel> = {
  beginner: { id: "beginner", name: "Beginner bot", iterations: 40, playoutDepth: 0 },
  club: { id: "club", name: "Club bot", iterations: 600, playoutDepth: 0 },
  expert: { id: "expert", name: "Expert bot", iterations: 3000, playoutDepth: 0 },
};

export interface HexReplayMove extends HexMove {
  packet: HexPacket;
  text: MoveText;
}

export type HexReplay = ReplayOf<HexOptions, HexReplayMove>;

export interface SimulateArgs {
  presetId: string;
  options: HexOptions;
  dark: BotLevel;
  light: BotLevel;
  seed: number;
  onMove?: (ply: number) => void;
  /** Play a what-if line: keep the recorded moves before the pick (seed must be the recorded game's). */
  branch?: BranchPlan<HexReplayMove>;
  /** Each move once its text is final. */
  onRecord?: (move: HexReplayMove, index: number) => void;
}

export function simulateGame(args: SimulateArgs): HexReplay {
  const { options, seed } = args;
  const rng = mulberry32(playSeed(seed, args.branch));
  const start = initialState(options);
  const lastWinPct = [50, 50];
  const seen = [false, false];

  const { moves, result } = runTurns<HexState, HexMove, HexPacket, HexReplayMove>({
    state: start,
    branch: args.branch,
    over: (s) => hexEngine.result(s),
    apply: (s, m) => applyMove(s, m),
    turn: (state, rec, pick) => {
      const level = state.toMove === 0 ? args.dark : args.light;
      let move: HexMove;
      let packet: HexPacket;
      if (rec) {
        move = moveOf<HexMove>(rec);
        packet = { ...rec.packet };
      } else {
        const search = steer(mctsSearch(hexEngine, state, level, rng), pick, (m) => moveNotation(state, m));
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
      return { cell: move.cell, swap: move.swap, packet, text };
    },
    onPly: (s) => args.onMove?.(s.ply),
    onMove: args.onRecord,
  });
  return {
    id: `${args.presetId}-${seed}`,
    game: "hex",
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

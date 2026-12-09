import { moveOf, playSeed, runTurns, steer, type BranchPlan } from "../../core/runner";
import { mulberry32 } from "../../core/rng";
import { attachReactions, type MoveText, type ReplayOf } from "../../core/packet";
import type { GameResult } from "../../core/game";
import type { BotLevel } from "../../bots/mcts";
import { EIGHTS_LEVELS, eightsSearch, type EightsLevel } from "./bot";
import { applyMove, gameResult, initialState, PLAYER_NAMES, type EightsMove, moveNotation, type EightsState } from "./engine";
import { buildFactPacket, checkTextAgainstPacket, explainMove, whyNot, insightFacts, type EightsPacket } from "./explain";
import type { EightsOptions } from "./options";

export interface EightsReplayMove {
  move: EightsMove;
  packet: EightsPacket;
  text: MoveText;
}

export type EightsReplay = ReplayOf<EightsOptions, EightsReplayMove>;

export interface SimulateArgs {
  presetId: string;
  options: EightsOptions;
  dark: BotLevel;
  light: BotLevel;
  seed: number;
  onMove?: (ply: number) => void;
  /** Play a what-if line: keep the recorded moves before the pick (seed must be the recorded game's). */
  branch?: BranchPlan<EightsReplayMove>;
  /** Each move once its text is final. */
  onRecord?: (move: EightsReplayMove, index: number) => void;
}

export function simulateGame(args: SimulateArgs): EightsReplay {
  const { options, seed } = args;
  const think = mulberry32(playSeed(seed, args.branch) ^ 0x2545f491);
  const start = initialState(options, seed);
  const lastWinPct = [50, 50];
  const seen = [false, false];

  const { moves, result } = runTurns<EightsState, EightsMove, EightsPacket, EightsReplayMove>({
    state: start,
    branch: args.branch,
    over: (s) => gameResult(s),
    apply: (s, m) => applyMove(s, m),
    turn: (state, rec, pick) => {
      const level = (state.toMove === 0 ? args.dark : args.light) as EightsLevel;
      let move: EightsMove;
      let packet: EightsPacket;
      if (rec) {
        move = rec.move;
        packet = { ...rec.packet };
      } else {
        const search = steer(eightsSearch(state, level, think), pick, (m) => moveNotation(m));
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
      return { move, packet, text };
    },
    onPly: (s) => args.onMove?.(s.ply),
    onMove: args.onRecord,
  });
  return {
    id: `${args.presetId}-${seed}`,
    game: "eights",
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

export { EIGHTS_LEVELS };

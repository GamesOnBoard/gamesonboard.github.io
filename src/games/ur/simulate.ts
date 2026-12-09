import { moveOf, playSeed, runTurns, steer, type BranchPlan } from "../../core/runner";
import { mulberry32 } from "../../core/rng";
import { attachReactions, type MoveText, type ReplayOf } from "../../core/packet";
import type { GameResult } from "../../core/game";
import type { BotLevel } from "../../bots/mcts";
import { UR_LEVELS, urSearch, type UrLevel } from "./bot";
import { applyMove, gameResult, initialState, PLAYER_NAMES, rollDice, moveNotation, type UrState, type UrMove } from "./engine";
import { buildFactPacket, checkTextAgainstPacket, explainMove, whyNot, insightFacts, type UrPacket } from "./explain";
import type { UrOptions } from "./options";

export interface UrReplayMove {
  roll: number;
  from: number;
  packet: UrPacket;
  text: MoveText;
}

export type UrReplay = ReplayOf<UrOptions, UrReplayMove>;

export interface SimulateArgs {
  presetId: string;
  options: UrOptions;
  dark: BotLevel;
  light: BotLevel;
  seed: number;
  onMove?: (ply: number) => void;
  /** Play a what-if line: keep the recorded moves before the pick (seed must be the recorded game's). */
  branch?: BranchPlan<UrReplayMove>;
  /** Each move once its text is final. */
  onRecord?: (move: UrReplayMove, index: number) => void;
}

export function simulateGame(args: SimulateArgs): UrReplay {
  const { options, seed } = args;
  const dice = mulberry32(playSeed(seed, args.branch));
  const think = mulberry32(playSeed(seed, args.branch) ^ 0x2545f491);
  const start = initialState(options);
  const lastWinPct = [50, 50];
  const seen = [false, false];

  const { moves, result } = runTurns<UrState, UrMove, UrPacket, UrReplayMove>({
    state: start,
    branch: args.branch,
    over: (s) => gameResult(s),
    apply: (s, m) => applyMove(s, m),
    turn: (state, rec, pick) => {
      state = { ...state, roll: (rec ?? pick?.original)?.roll ?? rollDice(dice) };
      const level = (state.toMove === 0 ? args.dark : args.light) as UrLevel;
      let move: UrMove;
      let packet: UrPacket;
      if (rec) {
        move = moveOf<UrMove>(rec);
        packet = { ...rec.packet };
      } else {
        const search = steer(urSearch(state, level, think), pick, (m) => moveNotation(m, state));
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
      const { roll, from } = move;
      const text = explainMove(packet);
      const problems = [text.what, text.insight ?? "", text.why, text.smart ?? ""].flatMap((t) => checkTextAgainstPacket(t, packet));
      if (problems.length) throw new Error(`Explanation failed the fact check: ${problems.join("; ")}`);
      return { roll, from, packet, text };
    },
    onPly: (s) => args.onMove?.(s.ply),
    onMove: args.onRecord,
  });
  return {
    id: `${args.presetId}-${seed}`,
    game: "ur",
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

export { UR_LEVELS };

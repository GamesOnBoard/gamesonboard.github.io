import { moveOf, playSeed, runTurns, steer, type BranchPlan } from "../../core/runner";
import { mulberry32 } from "../../core/rng";
import { attachReactions, type MoveText, type ReplayOf } from "../../core/packet";
import type { GameResult } from "../../core/game";
import type { BotLevel } from "../../bots/mcts";
import { LIARS_LEVELS, liarsSearch, type LiarsLevel } from "./bot";
import { applyMove, challengeLoser, gameResult, initialState, PLAYER_NAMES, rollDice, startDice, type LiarsMove, moveNotation, type LiarsState } from "./engine";
import { buildFactPacket, checkTextAgainstPacket, explainMove, whyNot, type LiarsPacket } from "./explain";
import type { LiarsOptions } from "./options";

export interface LiarsReplayMove {
  move: LiarsMove;
  packet: LiarsPacket;
  text: MoveText;
}

export type LiarsReplay = ReplayOf<LiarsOptions, LiarsReplayMove> & { startDice: number[][] };

export interface SimulateArgs {
  presetId: string;
  options: LiarsOptions;
  dark: BotLevel;
  light: BotLevel;
  seed: number;
  onMove?: (ply: number) => void;
  /** Play a what-if line: keep the recorded moves before the pick (seed must be the recorded game's). */
  branch?: BranchPlan<LiarsReplayMove>;
  /** Each move once its text is final. */
  onRecord?: (move: LiarsReplayMove, index: number) => void;
}

export function simulateGame(args: SimulateArgs): LiarsReplay {
  const { options, seed } = args;
  const dice = mulberry32(seed);
  const think = mulberry32(playSeed(seed, args.branch) ^ 0x2545f491);
  const k = startDice(options);
  const first = [rollDice(dice, k), rollDice(dice, k)];
  const start = initialState(options, first);
  // A what-if line keeps the recorded opening dice but rolls its own after the pick.
  const rolls = args.branch ? mulberry32(args.branch.seed) : dice;
  const lastWinPct = [50, 50];
  const seen = [false, false];

  const { moves, result } = runTurns<LiarsState, LiarsMove, LiarsPacket, LiarsReplayMove>({
    state: start,
    branch: args.branch,
    over: (s) => gameResult(s),
    apply: (s, m) => applyMove(s, m),
    turn: (state, rec, pick) => {
      const level = (state.toMove === 0 ? args.dark : args.light) as LiarsLevel;
      let move: LiarsMove;
      let packet: LiarsPacket;
      if (rec) {
        move = rec.move;
        packet = { ...rec.packet };
      } else {
        const search = steer(liarsSearch(state, level, think), pick, (m) => moveNotation(m));
        move = search.move;
        if (move.kind !== "bid") {
          const loser = challengeLoser(state, move.kind);
          const counts = [state.dice[0].length, state.dice[1].length];
          counts[loser]--;
          move = { kind: move.kind, next: counts.map((c) => rollDice(rolls, c)) };
        }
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
    game: "liars",
    presetId: args.presetId,
    options,
    seed,
    startDice: first,
    players: [
      { side: PLAYER_NAMES[0], bot: args.dark },
      { side: PLAYER_NAMES[1], bot: args.light },
    ],
    moves,
    result,
    keyMoments: moves.filter((m) => m.packet.keyMoment).map((m) => m.packet.ply),
  };
}

export { LIARS_LEVELS };

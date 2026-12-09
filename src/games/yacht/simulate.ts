import { moveOf, playSeed, runTurns, steer, type BranchPlan } from "../../core/runner";
import { mulberry32 } from "../../core/rng";
import { attachReactions, type MoveText, type ReplayOf } from "../../core/packet";
import type { GameResult } from "../../core/game";
import type { BotLevel } from "../../bots/mcts";
import { YACHT_LEVELS, yachtSearch, type YachtLevel } from "./bot";
import { applyMove, gameResult, initialState, PLAYER_NAMES, rollDice, type YachtMove, moveNotation, type YachtState } from "./engine";
import { buildFactPacket, checkTextAgainstPacket, explainMove, whyNot, insightFacts, type YachtPacket } from "./explain";
import type { YachtOptions } from "./options";

export interface YachtReplayMove {
  move: YachtMove;
  packet: YachtPacket;
  text: MoveText;
}

export type YachtReplay = ReplayOf<YachtOptions, YachtReplayMove>;

export interface SimulateArgs {
  presetId: string;
  options: YachtOptions;
  dark: BotLevel;
  light: BotLevel;
  seed: number;
  onMove?: (ply: number) => void;
  /** Play a what-if line: keep the recorded moves before the pick (seed must be the recorded game's). */
  branch?: BranchPlan<YachtReplayMove>;
  /** Each move once its text is final. */
  onRecord?: (move: YachtReplayMove, index: number) => void;
}

export function simulateGame(args: SimulateArgs): YachtReplay {
  const { options, seed } = args;
  const dice = mulberry32(playSeed(seed, args.branch));
  const think = mulberry32(playSeed(seed, args.branch) ^ 0x2545f491);
  const start = initialState(options);
  const lastWinPct = [50, 50];
  const seen = [false, false];

  const { moves, result } = runTurns<YachtState, YachtMove, YachtPacket, YachtReplayMove>({
    state: start,
    branch: args.branch,
    over: (s) => gameResult(s),
    apply: (s, m) => applyMove(s, m),
    turn: (state, rec, pick) => {
      const level = (state.toMove === 0 ? args.dark : args.light) as YachtLevel;
      let move: YachtMove;
      let packet: YachtPacket;
      if (rec) {
        move = rec.move;
        packet = { ...rec.packet };
      } else {
        const search = steer(yachtSearch(state, level, think), pick, (m) => moveNotation(m, state.dice === null));
        const c = search.move;
        move = c.kind === "roll" ? { kind: "roll", keep: c.keep, result: rollDice(dice, 5 - c.keep.length) } : c;
        packet = buildFactPacket(state, move, search, lastWinPct[state.toMove]);
      }
      if (!seen[state.toMove]) {
        packet.swing = 0;
        seen[state.toMove] = true;
      }
      lastWinPct[state.toMove] = packet.winPct;
      return { move, packet, before: state };
    },
    react: (ps) => attachReactions(ps, undefined, (p) => (p as YachtPacket).kind !== "roll" && p.legalMoveCount <= 1),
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
    game: "yacht",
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

export { YACHT_LEVELS };

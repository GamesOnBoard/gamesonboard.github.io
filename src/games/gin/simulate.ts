import { moveOf, playSeed, runTurns, steer, type BranchPlan } from "../../core/runner";
import type { BotLevel } from "../../bots/mcts";
import { mulberry32 } from "../../core/rng";
import { attachReactions, type MoveText, type ReplayOf } from "../../core/packet";
import type { GameResult } from "../../core/game";
import { GIN_LEVELS, ginSearch, type GinLevel } from "./bot";
import { applyMove, gameResult, initialState, PLAYER_NAMES, type GinMove, moveNotation, type GinState } from "./engine";
import { buildFactPacket, checkTextAgainstPacket, explainMove, insightFacts, type GinPacket } from "./explain";
import type { GinOptions } from "./options";

export interface GinReplayMove {
  move: GinMove;
  packet: GinPacket;
  text: MoveText;
}

export type GinReplay = ReplayOf<GinOptions, GinReplayMove>;

export interface SimulateArgs {
  presetId: string;
  options: GinOptions;
  /** Bot for South. */
  dark: BotLevel;
  /** Bot for North. */
  light: BotLevel;
  seed: number;
  onMove?: (ply: number) => void;
  /** Play a what-if line: keep the recorded moves before the pick (seed must be the recorded game's). */
  branch?: BranchPlan<GinReplayMove>;
  /** Each move once its text is final. */
  onRecord?: (move: GinReplayMove, index: number) => void;
}

export function simulateGame(args: SimulateArgs): GinReplay {
  const { options, seed } = args;
  const think = mulberry32(playSeed(seed, args.branch) ^ 0x2545f491);
  const start = initialState(options, seed);
  const lastWinPct = [50, 50];
  const lastHand = [-1, -1];
  // Upcards each seat has taken this hand (the other bot may avoid feeding them).
  let picked: number[][] = [[], []];
  let hand = 0;

  const { moves, result } = runTurns<GinState, GinMove, GinPacket, GinReplayMove>({
    state: start,
    branch: args.branch,
    over: (s) => gameResult(s),
    apply: (s, m) => applyMove(s, m),
    turn: (state, rec, pick) => {
      if (state.hand !== hand) {
        hand = state.hand;
        picked = [[], []];
      }
      const me = state.toMove;
      const bot = (me === 0 ? args.dark : args.light) as GinLevel;
      let move: GinMove;
      let packet: GinPacket;
      if (rec) {
        move = rec.move;
        packet = { ...rec.packet };
      } else {
        const search = steer(ginSearch(state, bot, think, picked[1 - me]), pick, (m) => moveNotation(state, m));
        move = search.move;
        packet = buildFactPacket(state, move, search, lastWinPct[me]);
      }
      if (lastHand[me] !== state.hand) {
        packet.swing = 0;
        lastHand[me] = state.hand;
      }
      if (move.kind === "draw" && move.from === "discard") picked[me].push(state.discard[state.discard.length - 1]);
      lastWinPct[me] = packet.winPct;
      return { move, packet, before: state };
    },
    react: (ps) => attachReactions(ps, 15),
    enrich: (s, m) => insightFacts(s, m),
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
    game: "gin",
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

export { GIN_LEVELS };

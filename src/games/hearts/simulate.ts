import { moveOf, playSeed, runTurns, steer, type BranchPlan } from "../../core/runner";
import { mulberry32 } from "../../core/rng";
import { attachReactions, type MoveText, type ReplayOf } from "../../core/packet";
import type { GameResult } from "../../core/game";
import { HEARTS_LEVELS, heartsSearch, type HeartsLevel } from "./bot";
import { applyMove, gameResult, initialState, PLAYER_NAMES, type HeartsMove, cardName, type HeartsState } from "./engine";
import { buildFactPacket, checkTextAgainstPacket, explainMove, whyNot, insightFacts, type HeartsPacket } from "./explain";
import type { HeartsOptions } from "./options";

export interface HeartsReplayMove {
  move: HeartsMove;
  packet: HeartsPacket;
  text: MoveText;
}

export type HeartsReplay = ReplayOf<HeartsOptions, HeartsReplayMove>;

export interface SimulateArgs {
  presetId: string;
  options: HeartsOptions;
  /** Bot per seat: South, West, North, East. */
  bots: HeartsLevel[];
  seed: number;
  onMove?: (ply: number) => void;
  /** Play a what-if line: keep the recorded moves before the pick (seed must be the recorded game's). */
  branch?: BranchPlan<HeartsReplayMove>;
  /** Each move once its text is final. */
  onRecord?: (move: HeartsReplayMove, index: number) => void;
}

export function simulateGame(args: SimulateArgs): HeartsReplay {
  const { options, seed } = args;
  const think = mulberry32(playSeed(seed, args.branch) ^ 0x2545f491);
  const start = initialState(options, seed);
  const lastWinPct = [25, 25, 25, 25];
  // Each seat's first card of a hand starts a fresh estimate (a new deal is not a key moment).
  const lastHand = [-1, -1, -1, -1];

  const { moves, result } = runTurns<HeartsState, HeartsMove, HeartsPacket, HeartsReplayMove>({
    state: start,
    branch: args.branch,
    over: (s) => gameResult(s),
    apply: (s, m) => applyMove(s, m),
    turn: (state, rec, pick) => {
      let move: HeartsMove;
      let packet: HeartsPacket;
      if (rec) {
        move = rec.move;
        packet = { ...rec.packet };
      } else {
        const search = steer(heartsSearch(state, args.bots[state.toMove], think), pick, (m) => (m.kind === "play" ? cardName(m.card) : ""));
        move = search.move;
        packet = buildFactPacket(state, move, search, lastWinPct[state.toMove]);
      }
      if (move.kind === "play" && lastHand[state.toMove] !== state.hand) {
        packet.swing = 0;
        lastHand[state.toMove] = state.hand;
      }
      if (move.kind === "play") lastWinPct[state.toMove] = packet.winPct;
      return { move, packet, before: state };
    },
    react: (ps) => attachReactions(ps, 10),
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
    game: "hearts",
    presetId: args.presetId,
    options,
    seed,
    players: [0, 1, 2, 3].map((q) => ({ side: PLAYER_NAMES[q], bot: args.bots[q] })),
    moves,
    result,
    keyMoments: moves.filter((m) => m.packet.keyMoment).map((m) => m.packet.ply),
  };
}

export { HEARTS_LEVELS };

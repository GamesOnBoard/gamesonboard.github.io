import { moveOf, playSeed, runTurns, steer, type BranchPlan } from "../../core/runner";
import { mulberry32 } from "../../core/rng";
import { attachReactions, type MoveText, type ReplayOf } from "../../core/packet";
import type { GameResult } from "../../core/game";
import { LUDO_LEVELS, ludoSearch, type LudoLevel } from "./bot";
import { applyMove, gameResult, initialState, PLAYER_NAMES, rollDie, seatsOf, moveNotation, type LudoState, type LudoMove } from "./engine";
import { buildFactPacket, checkTextAgainstPacket, explainMove, whyNot, insightFacts, type LudoPacket } from "./explain";
import type { LudoOptions } from "./options";

export interface LudoReplayMove {
  die: number;
  token: number;
  packet: LudoPacket;
  text: MoveText;
}

export type LudoReplay = ReplayOf<LudoOptions, LudoReplayMove>;

export interface SimulateArgs {
  presetId: string;
  options: LudoOptions;
  /** Bot per seat (Red, Green, Yellow, Blue); seats not playing are ignored. */
  bots: LudoLevel[];
  seed: number;
  onMove?: (ply: number) => void;
  /** Play a what-if line: keep the recorded moves before the pick (seed must be the recorded game's). */
  branch?: BranchPlan<LudoReplayMove>;
  /** Each move once its text is final. */
  onRecord?: (move: LudoReplayMove, index: number) => void;
}

const NOBODY: LudoLevel = { id: "none", name: "Not playing", iterations: 0, playoutDepth: 0, lookahead: false, noise: 0 };

export function simulateGame(args: SimulateArgs): LudoReplay {
  const { options, seed } = args;
  const dice = mulberry32(playSeed(seed, args.branch));
  const think = mulberry32(playSeed(seed, args.branch) ^ 0x2545f491);
  const seats = seatsOf(options);
  const start = initialState(options);
  const lastWinPct = [25, 25, 25, 25].map(() => Math.round(100 / seats.length));

  const { moves, result } = runTurns<LudoState, LudoMove, LudoPacket, LudoReplayMove>({
    state: start,
    branch: args.branch,
    over: (s) => gameResult(s),
    apply: (s, m) => applyMove(s, m),
    turn: (state, rec, pick) => {
      state = { ...state, die: (rec ?? pick?.original)?.die ?? rollDie(dice) };
      let move: LudoMove;
      let packet: LudoPacket;
      if (rec) {
        move = moveOf<LudoMove>(rec);
        packet = { ...rec.packet };
      } else {
        const search = steer(ludoSearch(state, args.bots[state.toMove], think), pick, (m) => moveNotation(m, state));
        move = search.move;
        packet = buildFactPacket(state, move, search, lastWinPct[state.toMove]);
      }
      lastWinPct[state.toMove] = packet.winPct;
      return { move, packet, before: state };
    },
    react: (ps) => attachReactions(ps, 8),
    enrich: (s, m) => insightFacts(s, m),
    whyNot: (s, m, alt) => whyNot(s, m, alt),
    record: (move, packet) => {
      const { die, token } = move;
      const text = explainMove(packet);
      const problems = [text.what, text.insight ?? "", text.why, text.smart ?? ""].flatMap((t) => checkTextAgainstPacket(t, packet));
      if (problems.length) throw new Error(`Explanation failed the fact check: ${problems.join("; ")}`);
      return { die, token, packet, text };
    },
    onPly: (s) => args.onMove?.(s.ply),
    onMove: args.onRecord,
  });
  return {
    id: `${args.presetId}-${seed}`,
    game: "ludo",
    presetId: args.presetId,
    options,
    seed,
    players: [0, 1, 2, 3].map((q) => ({ side: PLAYER_NAMES[q], bot: seats.includes(q) ? args.bots[q] : NOBODY })),
    moves,
    result,
    keyMoments: moves.filter((m) => m.packet.keyMoment).map((m) => m.packet.ply),
  };
}

export { LUDO_LEVELS };

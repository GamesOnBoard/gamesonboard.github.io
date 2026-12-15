import { moveOf, playSeed, runTurns, steer, type BranchPlan } from "../../core/runner";
import { lookaheadSearch, type LookaheadLevel } from "../../bots/lookahead";
import { mulberry32 } from "../../core/rng";
import { attachReactions, type MoveText, type ReplayOf } from "../../core/packet";
import type { GameResult } from "../../core/game";
import WEIGHTS from "./weights.json";
import { rollerWins, type NetWeights } from "./net";
import type { PlayerId } from "../../core/game";
import { applyMove, gameResult, backgammonEngine, initialState, openingRoll, PLAYER_NAMES, rollDice, type BackgammonMove, type BackgammonStep, moveNotation, type BackgammonState } from "./engine";
import { buildFactPacket, checkTextAgainstPacket, explainMove, whyNot, insightFacts, type BackgammonPacket } from "./explain";
import type { BackgammonOptions } from "./options";

/**
 * Bot strengths for backgammon (guesses, to tune). Beginner judges plays by
 * the position alone, with noise; Club and Expert also look at every roll
 * the opponent might get next and their best reply.
 */
/**
 * The bots judge positions with our self-trained network (net.ts) in the
 * standard game. The 3-checker short game is a different shape of race, so it
 * keeps the hand-written estimate.
 */
export const botEngine = {
  ...backgammonEngine,
  heuristic: (s: BackgammonState, player: PlayerId) => {
    if (s.options.shortGame) return backgammonEngine.heuristic!(s, player);
    const r = gameResult(s);
    if (r) return r.winner === null ? 0.5 : r.winner === player ? 1 : 0;
    const v = rollerWins(WEIGHTS as NetWeights, s);
    return s.toMove === player ? v : 1 - v;
  },
};

export const BG_LEVELS: Record<string, LookaheadLevel> = {
  beginner: { id: "beginner", name: "Beginner bot", iterations: 0, playoutDepth: 0, shortlist: 0, noise: 0.06 },
  club: { id: "club", name: "Club bot", iterations: 0, playoutDepth: 0, shortlist: 2, noise: 0.005 },
  expert: { id: "expert", name: "Expert bot", iterations: 0, playoutDepth: 0, shortlist: 8, noise: 0 },
};

export interface BackgammonReplayMove {
  dice: number[];
  steps: BackgammonStep[];
  packet: BackgammonPacket;
  text: MoveText;
}

export type BackgammonReplay = ReplayOf<BackgammonOptions, BackgammonReplayMove>;

export interface SimulateArgs {
  presetId: string;
  options: BackgammonOptions;
  dark: LookaheadLevel;
  light: LookaheadLevel;
  seed: number;
  onMove?: (ply: number) => void;
  /** Play a what-if line: keep the recorded moves before the pick (seed must be the recorded game's). */
  branch?: BranchPlan<BackgammonReplayMove>;
  /** Each move once its text is final. */
  onRecord?: (move: BackgammonReplayMove, index: number) => void;
}

/** Play one bot-vs-bot game and record every turn with its explanation. */
export function simulateGame(args: SimulateArgs): BackgammonReplay {
  const { options, seed } = args;
  // Separate dice and bot streams, so bot strength never changes the dice.
  const dice = mulberry32(seed);
  const think = mulberry32(playSeed(seed, args.branch) ^ 0x5bd1e995);
  const opening = openingRoll(dice);
  const start = initialState(options, opening.first, opening.dice);
  // A what-if line keeps the recorded opening but rolls its own dice after the pick.
  const rolls = args.branch ? mulberry32(args.branch.seed) : dice;
  const lastWinPct = [50, 50];

  const { moves, result } = runTurns<BackgammonState, BackgammonMove, BackgammonPacket, BackgammonReplayMove>({
    state: start,
    branch: args.branch,
    over: (s) => backgammonEngine.result(s),
    apply: (s, m) => applyMove(s, m),
    turn: (state, rec, pick) => {
      if (!state.dice) state = { ...state, dice: (rec ?? pick?.original)?.dice ?? rollDice(rolls) };
      const level = state.toMove === 0 ? args.dark : args.light;
      let move: BackgammonMove;
      let packet: BackgammonPacket;
      if (rec) {
        move = moveOf<BackgammonMove>(rec);
        packet = { ...rec.packet };
      } else {
        const search = steer(lookaheadSearch(botEngine, state, level, think), pick, (m) => moveNotation(m));
        move = search.move;
        packet = buildFactPacket(state, move, search, lastWinPct[state.toMove]);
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
      return { dice: move.dice, steps: move.steps, packet, text };
    },
    onPly: (s) => args.onMove?.(s.ply),
    onMove: args.onRecord,
  });
  return {
    id: `${args.presetId}-${seed}`,
    game: "backgammon",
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

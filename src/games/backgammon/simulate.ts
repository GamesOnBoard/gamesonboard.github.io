import { lookaheadSearch, type LookaheadLevel } from "../../bots/lookahead";
import { mulberry32 } from "../../core/rng";
import { attachReactions, type MoveText, type ReplayOf } from "../../core/packet";
import type { GameResult } from "../../core/game";
import {
  applyMove,
  backgammonEngine,
  initialState,
  openingRoll,
  PLAYER_NAMES,
  rollDice,
  type BackgammonMove,
  type BackgammonStep,
} from "./engine";
import { buildFactPacket, checkTextAgainstPacket, explainMove, type BackgammonPacket } from "./explain";
import type { BackgammonOptions } from "./options";

/**
 * Bot strengths for backgammon (guesses, to tune). Beginner judges plays by
 * the position alone, with noise; Club and Expert also look at every roll
 * the opponent might get next and their best reply.
 */
export const BG_LEVELS: Record<string, LookaheadLevel> = {
  beginner: { id: "beginner", name: "Beginner bot", iterations: 0, playoutDepth: 0, shortlist: 0, noise: 0.08 },
  club: { id: "club", name: "Club bot", iterations: 0, playoutDepth: 0, shortlist: 3, noise: 0.01 },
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
}

/** Play one bot-vs-bot game and record every turn with its explanation. */
export function simulateGame(args: SimulateArgs): BackgammonReplay {
  const { options, seed } = args;
  // Separate dice and bot streams, so bot strength never changes the dice.
  const dice = mulberry32(seed);
  const think = mulberry32(seed ^ 0x5bd1e995);
  const opening = openingRoll(dice);
  let state = initialState(options, opening.first, opening.dice);
  const played: Array<{ move: BackgammonMove; packet: BackgammonPacket }> = [];
  const lastWinPct = [50, 50];
  let result: GameResult | null = null;
  while (!(result = backgammonEngine.result(state))) {
    if (!state.dice) state = { ...state, dice: rollDice(dice) };
    const level = state.toMove === 0 ? args.dark : args.light;
    const search = lookaheadSearch(backgammonEngine, state, level, think);
    const packet = buildFactPacket(state, search.move, search, lastWinPct[state.toMove]);
    played.push({ move: search.move, packet });
    lastWinPct[state.toMove] = packet.winPct;
    state = applyMove(state, search.move);
    args.onMove?.(state.ply);
  }
  attachReactions(played.map((p) => p.packet));
  const moves = played.map(({ move, packet }) => {
    const text = explainMove(packet);
    const problems = [text.what, text.why, text.smart ?? ""].flatMap((t) => checkTextAgainstPacket(t, packet));
    if (problems.length) throw new Error(`Explanation failed the fact check: ${problems.join("; ")}`);
    return { dice: move.dice, steps: move.steps, packet, text };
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

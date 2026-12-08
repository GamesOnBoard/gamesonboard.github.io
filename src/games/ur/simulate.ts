import { mulberry32 } from "../../core/rng";
import { attachReactions, type MoveText, type ReplayOf } from "../../core/packet";
import type { GameResult } from "../../core/game";
import type { BotLevel } from "../../bots/mcts";
import { UR_LEVELS, urSearch, type UrLevel } from "./bot";
import { applyMove, gameResult, initialState, PLAYER_NAMES, rollDice } from "./engine";
import { buildFactPacket, checkTextAgainstPacket, explainMove, type UrPacket } from "./explain";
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
}

export function simulateGame(args: SimulateArgs): UrReplay {
  const { options, seed } = args;
  const dice = mulberry32(seed);
  const think = mulberry32(seed ^ 0x2545f491);
  let state = initialState(options);
  const played: Array<{ roll: number; from: number; packet: UrPacket }> = [];
  const lastWinPct = [50, 50];
  const seen = [false, false];
  let result: GameResult | null = null;
  while (!(result = gameResult(state))) {
    state = { ...state, roll: rollDice(dice) };
    const level = (state.toMove === 0 ? args.dark : args.light) as UrLevel;
    const search = urSearch(state, level, think);
    const packet = buildFactPacket(state, search.move, search, lastWinPct[state.toMove]);
    if (!seen[state.toMove]) {
      packet.swing = 0;
      seen[state.toMove] = true;
    }
    played.push({ roll: search.move.roll, from: search.move.from, packet });
    lastWinPct[state.toMove] = packet.winPct;
    state = applyMove(state, search.move);
    args.onMove?.(state.ply);
  }
  attachReactions(played.map((p) => p.packet));
  const moves = played.map(({ roll, from, packet }) => {
    const text = explainMove(packet);
    const problems = [text.what, text.why, text.smart ?? ""].flatMap((t) => checkTextAgainstPacket(t, packet));
    if (problems.length) throw new Error(`Explanation failed the fact check: ${problems.join("; ")}`);
    return { roll, from, packet, text };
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

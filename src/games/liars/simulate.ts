import { mulberry32 } from "../../core/rng";
import { attachReactions, type MoveText, type ReplayOf } from "../../core/packet";
import type { GameResult } from "../../core/game";
import type { BotLevel } from "../../bots/mcts";
import { LIARS_LEVELS, liarsSearch, type LiarsLevel } from "./bot";
import { applyMove, challengeLoser, gameResult, initialState, PLAYER_NAMES, rollDice, startDice, type LiarsMove } from "./engine";
import { buildFactPacket, checkTextAgainstPacket, explainMove, type LiarsPacket } from "./explain";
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
}

export function simulateGame(args: SimulateArgs): LiarsReplay {
  const { options, seed } = args;
  const dice = mulberry32(seed);
  const think = mulberry32(seed ^ 0x2545f491);
  const k = startDice(options);
  const first = [rollDice(dice, k), rollDice(dice, k)];
  let state = initialState(options, first);
  const played: Array<{ move: LiarsMove; packet: LiarsPacket }> = [];
  const lastWinPct = [50, 50];
  const seen = [false, false];
  let result: GameResult | null = null;
  while (!(result = gameResult(state))) {
    const level = (state.toMove === 0 ? args.dark : args.light) as LiarsLevel;
    const search = liarsSearch(state, level, think);
    let move = search.move;
    if (move.kind !== "bid") {
      const loser = challengeLoser(state, move.kind);
      const counts = [state.dice[0].length, state.dice[1].length];
      counts[loser]--;
      move = { kind: move.kind, next: counts.map((c) => rollDice(dice, c)) };
    }
    const packet = buildFactPacket(state, move, search, lastWinPct[state.toMove]);
    if (!seen[state.toMove]) {
      packet.swing = 0;
      seen[state.toMove] = true;
    }
    played.push({ move, packet });
    lastWinPct[state.toMove] = packet.winPct;
    state = applyMove(state, move);
    args.onMove?.(state.ply);
  }
  attachReactions(played.map((p) => p.packet));
  const moves = played.map(({ move, packet }) => {
    const text = explainMove(packet);
    const problems = [text.what, text.why, text.smart ?? ""].flatMap((t) => checkTextAgainstPacket(t, packet));
    if (problems.length) throw new Error(`Explanation failed the fact check: ${problems.join("; ")}`);
    return { move, packet, text };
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

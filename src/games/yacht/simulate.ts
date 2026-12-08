import { mulberry32 } from "../../core/rng";
import { attachReactions, type MoveText, type ReplayOf } from "../../core/packet";
import type { GameResult } from "../../core/game";
import type { BotLevel } from "../../bots/mcts";
import { YACHT_LEVELS, yachtSearch, type YachtLevel } from "./bot";
import { applyMove, gameResult, initialState, PLAYER_NAMES, rollDice, type YachtMove } from "./engine";
import { buildFactPacket, checkTextAgainstPacket, explainMove, type YachtPacket } from "./explain";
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
}

export function simulateGame(args: SimulateArgs): YachtReplay {
  const { options, seed } = args;
  const dice = mulberry32(seed);
  const think = mulberry32(seed ^ 0x2545f491);
  let state = initialState(options);
  const played: Array<{ move: YachtMove; packet: YachtPacket }> = [];
  const lastWinPct = [50, 50];
  const seen = [false, false];
  let result: GameResult | null = null;
  while (!(result = gameResult(state))) {
    const level = (state.toMove === 0 ? args.dark : args.light) as YachtLevel;
    const search = yachtSearch(state, level, think);
    const c = search.move;
    const move: YachtMove = c.kind === "roll" ? { kind: "roll", keep: c.keep, result: rollDice(dice, 5 - c.keep.length) } : c;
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
  // A turn opens with a roll: one move, but the bot rates the position, so it is the reply that shows a swing.
  attachReactions(played.map((p) => p.packet), undefined, (p) => (p as YachtPacket).kind !== "roll" && p.legalMoveCount <= 1);
  const moves = played.map(({ move, packet }) => {
    const text = explainMove(packet);
    const problems = [text.what, text.why, text.smart ?? ""].flatMap((t) => checkTextAgainstPacket(t, packet));
    if (problems.length) throw new Error(`Explanation failed the fact check: ${problems.join("; ")}`);
    return { move, packet, text };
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

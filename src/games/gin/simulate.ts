import type { BotLevel } from "../../bots/mcts";
import { mulberry32 } from "../../core/rng";
import { attachReactions, type MoveText, type ReplayOf } from "../../core/packet";
import type { GameResult } from "../../core/game";
import { GIN_LEVELS, ginSearch, type GinLevel } from "./bot";
import { applyMove, gameResult, initialState, PLAYER_NAMES, type GinMove } from "./engine";
import { buildFactPacket, checkTextAgainstPacket, explainMove, type GinPacket } from "./explain";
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
}

export function simulateGame(args: SimulateArgs): GinReplay {
  const { options, seed } = args;
  const think = mulberry32(seed ^ 0x2545f491);
  let state = initialState(options, seed);
  const played: Array<{ move: GinMove; packet: GinPacket }> = [];
  const lastWinPct = [50, 50];
  const lastHand = [-1, -1];
  // Upcards each seat has taken this hand (the other bot may avoid feeding them).
  let picked: number[][] = [[], []];
  let hand = 0;
  let result: GameResult | null = null;
  while (!(result = gameResult(state))) {
    if (state.hand !== hand) {
      hand = state.hand;
      picked = [[], []];
    }
    const me = state.toMove;
    const bot = (me === 0 ? args.dark : args.light) as GinLevel;
    const search = ginSearch(state, bot, think, picked[1 - me]);
    const packet = buildFactPacket(state, search.move, search, lastWinPct[me]);
    if (lastHand[me] !== state.hand) {
      packet.swing = 0;
      lastHand[me] = state.hand;
    }
    if (search.move.kind === "draw" && search.move.from === "discard") picked[me].push(state.discard[state.discard.length - 1]);
    played.push({ move: search.move, packet });
    lastWinPct[me] = packet.winPct;
    state = applyMove(state, search.move);
    args.onMove?.(state.ply);
  }
  attachReactions(played.map((p) => p.packet), 15);
  const moves = played.map(({ move, packet }) => {
    const text = explainMove(packet);
    const problems = [text.what, text.why, text.smart ?? ""].flatMap((t) => checkTextAgainstPacket(t, packet));
    if (problems.length) throw new Error(`Explanation failed the fact check: ${problems.join("; ")}`);
    return { move, packet, text };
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

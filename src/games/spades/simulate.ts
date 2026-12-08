import { mulberry32 } from "../../core/rng";
import { attachReactions, type MoveText, type ReplayOf } from "../../core/packet";
import type { GameResult } from "../../core/game";
import { SPADES_LEVELS, spadesSearch, type SpadesLevel } from "./bot";
import { applyMove, gameResult, initialState, TEAM_NAMES, type SpadesMove } from "./engine";
import { buildFactPacket, checkTextAgainstPacket, explainMove, type SpadesPacket } from "./explain";
import type { SpadesOptions } from "./options";

export interface SpadesReplayMove {
  move: SpadesMove;
  packet: SpadesPacket;
  text: MoveText;
}

export type SpadesReplay = ReplayOf<SpadesOptions, SpadesReplayMove>;

export interface SimulateArgs {
  presetId: string;
  options: SpadesOptions;
  /** Bot per seat: South, West, North, East. */
  bots: SpadesLevel[];
  seed: number;
  onMove?: (ply: number) => void;
}

export function simulateGame(args: SimulateArgs): SpadesReplay {
  const { options, seed } = args;
  const think = mulberry32(seed ^ 0x2545f491);
  let state = initialState(options, seed);
  const played: Array<{ move: SpadesMove; packet: SpadesPacket }> = [];
  const lastWinPct = [50, 50, 50, 50];
  // Each seat's first card of a hand starts a fresh estimate (a new deal is not a key moment).
  const lastHand = [-1, -1, -1, -1];
  let result: GameResult | null = null;
  while (!(result = gameResult(state))) {
    const search = spadesSearch(state, args.bots[state.toMove], think);
    const packet = buildFactPacket(state, search.move, search, lastWinPct[state.toMove]);
    if (search.move.kind === "play" && lastHand[state.toMove] !== state.hand) {
      packet.swing = 0;
      lastHand[state.toMove] = state.hand;
    }
    played.push({ move: search.move, packet });
    if (search.move.kind === "play") lastWinPct[state.toMove] = packet.winPct;
    state = applyMove(state, search.move);
    args.onMove?.(state.ply);
  }
  attachReactions(played.map((p) => p.packet), 10);
  const moves = played.map(({ move, packet }) => {
    const text = explainMove(packet);
    const problems = [text.what, text.why, text.smart ?? ""].flatMap((t) => checkTextAgainstPacket(t, packet));
    if (problems.length) throw new Error(`Explanation failed the fact check: ${problems.join("; ")}`);
    return { move, packet, text };
  });
  return {
    id: `${args.presetId}-${seed}`,
    game: "spades",
    presetId: args.presetId,
    options,
    seed,
    // The result names a team, so each seat is labelled with its team.
    players: [0, 1, 2, 3].map((q) => ({ side: TEAM_NAMES[q % 2], bot: args.bots[q] })),
    moves,
    result,
    keyMoments: moves.filter((m) => m.packet.keyMoment).map((m) => m.packet.ply),
  };
}

export { SPADES_LEVELS };

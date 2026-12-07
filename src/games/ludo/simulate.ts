import { mulberry32 } from "../../core/rng";
import { attachReactions, type MoveText, type ReplayOf } from "../../core/packet";
import type { GameResult } from "../../core/game";
import { LUDO_LEVELS, ludoSearch, type LudoLevel } from "./bot";
import { applyMove, gameResult, initialState, PLAYER_NAMES, rollDie, seatsOf } from "./engine";
import { buildFactPacket, checkTextAgainstPacket, explainMove, type LudoPacket } from "./explain";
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
}

const NOBODY: LudoLevel = { id: "none", name: "Not playing", iterations: 0, playoutDepth: 0, lookahead: false, noise: 0 };

export function simulateGame(args: SimulateArgs): LudoReplay {
  const { options, seed } = args;
  const dice = mulberry32(seed);
  const think = mulberry32(seed ^ 0x2545f491);
  const seats = seatsOf(options);
  let state = initialState(options);
  const played: Array<{ die: number; token: number; packet: LudoPacket }> = [];
  const lastWinPct = [25, 25, 25, 25].map(() => Math.round(100 / seats.length));
  let result: GameResult | null = null;
  while (!(result = gameResult(state))) {
    state = { ...state, die: rollDie(dice) };
    const search = ludoSearch(state, args.bots[state.toMove], think);
    const packet = buildFactPacket(state, search.move, search, lastWinPct[state.toMove]);
    played.push({ die: search.move.die, token: search.move.token, packet });
    lastWinPct[state.toMove] = packet.winPct;
    state = applyMove(state, search.move);
    args.onMove?.(state.ply);
  }
  attachReactions(played.map((p) => p.packet), 8);
  const moves = played.map(({ die, token, packet }) => {
    const text = explainMove(packet);
    const problems = [text.what, text.why, text.smart ?? ""].flatMap((t) => checkTextAgainstPacket(t, packet));
    if (problems.length) throw new Error(`Explanation failed the fact check: ${problems.join("; ")}`);
    return { die, token, packet, text };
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

import { PRESETS } from "../../src/games/shogi/options";
import { SHOGI_LEVELS, simulateGame, type SimulateArgs } from "../../src/games/shogi/simulate";
import type { GameScript } from "../simulate";

export const script: GameScript = {
  id: "shogi",
  presets: PRESETS as GameScript["presets"],
  levels: SHOGI_LEVELS,
  defaultMatchups: "expert-club,club-beginner,club-club",
  simulate: (a) => simulateGame(a as SimulateArgs),
};

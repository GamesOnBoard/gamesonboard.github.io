import { PRESETS } from "../../src/games/tafl/options";
import { TAFL_LEVELS, simulateGame, type SimulateArgs } from "../../src/games/tafl/simulate";
import type { GameScript } from "../simulate";

export const script: GameScript = {
  id: "tafl",
  presets: PRESETS as GameScript["presets"],
  levels: TAFL_LEVELS,
  defaultMatchups: "expert-club,club-beginner,club-club",
  simulate: (a) => simulateGame(a as SimulateArgs),
};

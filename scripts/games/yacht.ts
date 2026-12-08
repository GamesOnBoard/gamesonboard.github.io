import { PRESETS } from "../../src/games/yacht/options";
import { YACHT_LEVELS, simulateGame, type SimulateArgs } from "../../src/games/yacht/simulate";
import type { GameScript } from "../simulate";

export const script: GameScript = {
  id: "yacht",
  presets: PRESETS as GameScript["presets"],
  levels: YACHT_LEVELS,
  defaultMatchups: "expert-club,club-beginner,club-club",
  simulate: (a) => simulateGame(a as SimulateArgs),
};

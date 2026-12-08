import { PRESETS } from "../../src/games/gin/options";
import { GIN_LEVELS, simulateGame, type SimulateArgs } from "../../src/games/gin/simulate";
import type { GameScript } from "../simulate";

export const script: GameScript = {
  id: "gin",
  presets: PRESETS as GameScript["presets"],
  levels: GIN_LEVELS,
  defaultMatchups: "club-club,club-beginner,expert-club",
  simulate: (a) => simulateGame(a as SimulateArgs),
};

import { PRESETS } from "../../src/games/ur/options";
import { UR_LEVELS, simulateGame, type SimulateArgs } from "../../src/games/ur/simulate";
import type { GameScript } from "../simulate";

export const script: GameScript = {
  id: "ur",
  presets: PRESETS as GameScript["presets"],
  levels: UR_LEVELS,
  defaultMatchups: "expert-club,club-beginner,club-club",
  simulate: (a) => simulateGame(a as SimulateArgs),
};

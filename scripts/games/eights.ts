import { PRESETS } from "../../src/games/eights/options";
import { EIGHTS_LEVELS, simulateGame, type SimulateArgs } from "../../src/games/eights/simulate";
import type { GameScript } from "../simulate";

export const script: GameScript = {
  id: "eights",
  presets: PRESETS as GameScript["presets"],
  levels: EIGHTS_LEVELS,
  defaultMatchups: "expert-club,club-beginner,club-club",
  simulate: (a) => simulateGame(a as SimulateArgs),
};

import { PRESETS } from "../../src/games/foxgeese/options";
import { FOXGEESE_LEVELS, simulateGame, type SimulateArgs } from "../../src/games/foxgeese/simulate";
import type { GameScript } from "../simulate";

export const script: GameScript = {
  id: "foxgeese",
  presets: PRESETS as GameScript["presets"],
  levels: FOXGEESE_LEVELS,
  defaultMatchups: "expert-club,club-expert,club-club",
  simulate: (a) => simulateGame(a as SimulateArgs),
};

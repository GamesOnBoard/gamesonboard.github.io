import { PRESETS } from "../../src/games/liars/options";
import { LIARS_LEVELS, simulateGame, type SimulateArgs } from "../../src/games/liars/simulate";
import type { GameScript } from "../simulate";

export const script: GameScript = {
  id: "liars",
  presets: PRESETS as GameScript["presets"],
  levels: LIARS_LEVELS,
  defaultMatchups: "expert-club,club-beginner,club-club",
  simulate: (a) => simulateGame(a as SimulateArgs),
};

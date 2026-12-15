import { BOT_LEVELS } from "../../src/games/checkers/simulate";
import { PRESETS } from "../../src/games/checkers/options";
import { simulateGame, type SimulateArgs } from "../../src/games/checkers/simulate";
import type { GameScript } from "../simulate";

export const script: GameScript = {
  id: "checkers",
  presets: PRESETS as GameScript["presets"],
  levels: BOT_LEVELS,
  defaultMatchups: "club-beginner,club-club,expert-club",
  simulate: (a) => simulateGame(a as SimulateArgs),
};

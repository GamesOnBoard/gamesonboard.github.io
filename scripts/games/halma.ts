import { PRESETS } from "../../src/games/halma/options";
import { BOT_LEVELS, simulateGame, type SimulateArgs } from "../../src/games/halma/simulate";
import type { GameScript } from "../simulate";

// Chinese Checkers uses its own, smaller search budgets (see simulate.ts).
export const script: GameScript = {
  id: "halma",
  presets: PRESETS as GameScript["presets"],
  levels: BOT_LEVELS,
  defaultMatchups: "club-beginner,club-club,expert-club",
  simulate: (a) => simulateGame(a as SimulateArgs),
};

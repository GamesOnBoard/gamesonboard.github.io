import { BOT_LEVELS } from "../../src/games/mancala/simulate";
import { PRESETS } from "../../src/games/mancala/options";
import { simulateGame, type SimulateArgs } from "../../src/games/mancala/simulate";
import type { GameScript } from "../simulate";

export const script: GameScript = {
  id: "mancala",
  presets: PRESETS as GameScript["presets"],
  levels: BOT_LEVELS,
  defaultMatchups: "club-beginner,club-club,expert-club",
  simulate: (a) => simulateGame(a as SimulateArgs),
};

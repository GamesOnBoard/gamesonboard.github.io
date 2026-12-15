import { BOT_LEVELS } from "../../src/games/reversi/simulate";
import { PRESETS } from "../../src/games/reversi/options";
import { simulateGame, type SimulateArgs } from "../../src/games/reversi/simulate";
import type { GameScript } from "../simulate";

export const script: GameScript = {
  id: "reversi",
  presets: PRESETS as GameScript["presets"],
  levels: BOT_LEVELS,
  defaultMatchups: "club-beginner,club-club,expert-club",
  simulate: (a) => simulateGame(a as SimulateArgs),
};

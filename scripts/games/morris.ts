import { BOT_LEVELS } from "../../src/games/morris/simulate";
import { PRESETS } from "../../src/games/morris/options";
import { simulateGame, type SimulateArgs } from "../../src/games/morris/simulate";
import type { GameScript } from "../simulate";

export const script: GameScript = {
  id: "morris",
  presets: PRESETS as GameScript["presets"],
  levels: BOT_LEVELS,
  defaultMatchups: "club-beginner,club-club,expert-club",
  simulate: (a) => simulateGame(a as SimulateArgs),
};

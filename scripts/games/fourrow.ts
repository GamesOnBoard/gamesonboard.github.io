import { BOT_LEVELS } from "../../src/games/fourrow/simulate";
import { PRESETS } from "../../src/games/fourrow/options";
import { simulateGame, type SimulateArgs } from "../../src/games/fourrow/simulate";
import type { GameScript } from "../simulate";

export const script: GameScript = {
  id: "fourrow",
  presets: PRESETS as GameScript["presets"],
  levels: BOT_LEVELS,
  defaultMatchups: "club-beginner,club-club,expert-club",
  simulate: (a) => simulateGame(a as SimulateArgs),
};

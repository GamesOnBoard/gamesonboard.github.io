import { PRESETS } from "../../src/games/backgammon/options";
import { BG_LEVELS, simulateGame, type SimulateArgs } from "../../src/games/backgammon/simulate";
import type { GameScript } from "../simulate";

export const script: GameScript = {
  id: "backgammon",
  presets: PRESETS as GameScript["presets"],
  levels: BG_LEVELS,
  defaultMatchups: "club-beginner,club-club,expert-club",
  simulate: (a) => simulateGame(a as SimulateArgs),
};

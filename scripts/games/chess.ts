import { PRESETS } from "../../src/games/chess/options";
import { CHESS_LEVELS, simulateGame, type SimulateArgs } from "../../src/games/chess/simulate";
import type { GameScript } from "../simulate";

export const script: GameScript = {
  id: "chess",
  presets: PRESETS as GameScript["presets"],
  levels: CHESS_LEVELS,
  defaultMatchups: "expert-club,club-beginner,club-club",
  simulate: (a) => simulateGame(a as SimulateArgs),
};

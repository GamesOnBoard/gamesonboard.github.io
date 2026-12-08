import { PRESETS } from "../../src/games/xiangqi/options";
import { XIANGQI_LEVELS, simulateGame, type SimulateArgs } from "../../src/games/xiangqi/simulate";
import type { GameScript } from "../simulate";

export const script: GameScript = {
  id: "xiangqi",
  presets: PRESETS as GameScript["presets"],
  levels: XIANGQI_LEVELS,
  defaultMatchups: "expert-club,club-beginner,club-club",
  simulate: (a) => simulateGame(a as SimulateArgs),
};

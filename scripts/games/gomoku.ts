import { BOT_LEVELS } from "../../src/bots/mcts";
import { PRESETS } from "../../src/games/gomoku/options";
import { simulateGame, type SimulateArgs } from "../../src/games/gomoku/simulate";
import type { GameScript } from "../simulate";

export const script: GameScript = {
  id: "gomoku",
  presets: PRESETS as GameScript["presets"],
  levels: BOT_LEVELS,
  defaultMatchups: "club-beginner,club-club,expert-club",
  simulate: (a) => simulateGame(a as SimulateArgs),
};

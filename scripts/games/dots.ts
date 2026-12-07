import { BOT_LEVELS } from "../../src/bots/mcts";
import { PRESETS } from "../../src/games/dots/options";
import { simulateGame, type SimulateArgs } from "../../src/games/dots/simulate";
import type { GameScript } from "../simulate";

export const script: GameScript = {
  id: "dots",
  presets: PRESETS as GameScript["presets"],
  levels: BOT_LEVELS,
  defaultMatchups: "club-beginner,club-club,expert-club",
  simulate: (a) => simulateGame(a as SimulateArgs),
};

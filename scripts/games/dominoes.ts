import { PRESETS } from "../../src/games/dominoes/options";
import { DOMINO_LEVELS, simulateGame, type SimulateArgs } from "../../src/games/dominoes/simulate";
import type { GameScript } from "../simulate";

export const script: GameScript = {
  id: "dominoes",
  presets: PRESETS as GameScript["presets"],
  levels: DOMINO_LEVELS,
  defaultMatchups: "expert-club,club-beginner,club-club",
  simulate: (a) => simulateGame(a as SimulateArgs),
};

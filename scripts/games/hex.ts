import { PRESETS } from "../../src/games/hex/options";
import { HEX_LEVELS, simulateGame, type SimulateArgs } from "../../src/games/hex/simulate";
import type { GameScript } from "../simulate";

export const script: GameScript = {
  id: "hex",
  presets: PRESETS as GameScript["presets"],
  levels: HEX_LEVELS,
  defaultMatchups: "club-beginner,club-club,expert-club",
  simulate: (a) => simulateGame(a as SimulateArgs),
};

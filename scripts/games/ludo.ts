import { PRESETS } from "../../src/games/ludo/options";
import { LUDO_LEVELS, simulateGame, type SimulateArgs } from "../../src/games/ludo/simulate";
import type { BotLevel } from "../../src/bots/mcts";
import type { GameScript } from "../simulate";

// Matchups name one bot per seat in turn order (Red, Green, Yellow, Blue); "dark" and
// "light" from the shared script fill Red/Yellow and Green/Blue.
export const script: GameScript = {
  id: "ludo",
  presets: PRESETS as GameScript["presets"],
  levels: LUDO_LEVELS,
  defaultMatchups: "expert-club,club-beginner,club-club",
  simulate: (a) => {
    const x = a as { presetId: string; options: SimulateArgs["options"]; dark: BotLevel; light: BotLevel; seed: number };
    const d = x.dark as SimulateArgs["bots"][number];
    const l = x.light as SimulateArgs["bots"][number];
    return simulateGame({ presetId: x.presetId, options: x.options, seed: x.seed, bots: [d, l, d, l] });
  },
};

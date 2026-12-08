import { PRESETS } from "../../src/games/hearts/options";
import { HEARTS_LEVELS, simulateGame, type SimulateArgs } from "../../src/games/hearts/simulate";
import type { BotLevel } from "../../src/bots/mcts";
import type { GameScript } from "../simulate";

// Matchups name the bot for South and North ("dark") and for West and East ("light").
export const script: GameScript = {
  id: "hearts",
  presets: PRESETS as GameScript["presets"],
  levels: HEARTS_LEVELS,
  defaultMatchups: "expert-club,club-beginner,club-club",
  simulate: (a) => {
    const x = a as { presetId: string; options: SimulateArgs["options"]; dark: BotLevel; light: BotLevel; seed: number };
    const d = x.dark as SimulateArgs["bots"][number];
    const l = x.light as SimulateArgs["bots"][number];
    return simulateGame({ presetId: x.presetId, options: x.options, seed: x.seed, bots: [d, l, d, l] });
  },
};

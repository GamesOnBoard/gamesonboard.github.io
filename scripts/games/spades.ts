import { PRESETS } from "../../src/games/spades/options";
import { SPADES_LEVELS, simulateGame, type SimulateArgs } from "../../src/games/spades/simulate";
import type { BotLevel } from "../../src/bots/mcts";
import type { GameScript } from "../simulate";

// Matchups name the bot for South and North ("dark") and for West and East ("light").
export const script: GameScript = {
  id: "spades",
  presets: PRESETS as GameScript["presets"],
  levels: SPADES_LEVELS,
  defaultMatchups: "expert-club,club-beginner,club-club",
  simulate: (a) => {
    const x = a as { presetId: string; options: SimulateArgs["options"]; dark: BotLevel; light: BotLevel; seed: number };
    const d = x.dark as SimulateArgs["bots"][number];
    const l = x.light as SimulateArgs["bots"][number];
    return simulateGame({ presetId: x.presetId, options: x.options, seed: x.seed, bots: [d, l, d, l] });
  },
};

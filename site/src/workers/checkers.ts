/// <reference lib="webworker" />
import { BOT_LEVELS } from "../../../src/bots/mcts";
import { simulateGame } from "../../../src/games/checkers/simulate";
import type { CheckersOptions } from "../../../src/games/checkers/options";

// Plays one custom-rules game in the visitor's browser, off the main thread.
self.onmessage = (e: MessageEvent<{ options: CheckersOptions; seed: number }>) => {
  const { options, seed } = e.data;
  const replay = simulateGame({
    presetId: "custom",
    options,
    dark: BOT_LEVELS.club,
    light: BOT_LEVELS.club,
    seed,
    onMove: (ply) => {
      if (ply % 5 === 0) self.postMessage({ type: "progress", ply });
    },
  });
  self.postMessage({ type: "done", replay });
};

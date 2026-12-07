/// <reference lib="webworker" />
import { BG_LEVELS, simulateGame } from "../../../src/games/backgammon/simulate";
import type { BackgammonOptions } from "../../../src/games/backgammon/options";

// Plays one custom-rules game in the visitor's browser, off the main thread.
self.onmessage = (e: MessageEvent<{ options: BackgammonOptions; seed: number }>) => {
  const { options, seed } = e.data;
  const replay = simulateGame({
    presetId: "custom",
    options,
    dark: BG_LEVELS.club,
    light: BG_LEVELS.club,
    seed,
    onMove: (ply) => {
      if (ply % 5 === 0) self.postMessage({ type: "progress", ply });
    },
  });
  self.postMessage({ type: "done", replay });
};

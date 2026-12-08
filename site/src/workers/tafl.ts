/// <reference lib="webworker" />
import { TAFL_LEVELS, simulateGame } from "../../../src/games/tafl/simulate";
import type { SimulateArgs } from "../../../src/games/tafl/simulate";

// Plays one custom-rules game in the visitor's browser, off the main thread.
self.onmessage = (e: MessageEvent<{ options: SimulateArgs["options"]; seed: number }>) => {
  const { options, seed } = e.data;
  const replay = simulateGame({
    presetId: "custom",
    options,
    dark: TAFL_LEVELS.club,
    light: TAFL_LEVELS.club,
    seed,
    onMove: (ply) => {
      if (ply % 5 === 0) self.postMessage({ type: "progress", ply });
    },
  });
  self.postMessage({ type: "done", replay });
};

/// <reference lib="webworker" />
import { EIGHTS_LEVELS, simulateGame } from "../../../src/games/eights/simulate";
import type { SimulateArgs } from "../../../src/games/eights/simulate";

// Plays one custom-rules game in the visitor's browser, off the main thread.
self.onmessage = (e: MessageEvent<{ options: SimulateArgs["options"]; seed: number }>) => {
  const { options, seed } = e.data;
  const replay = simulateGame({
    presetId: "custom",
    options,
    dark: EIGHTS_LEVELS.club,
    light: EIGHTS_LEVELS.club,
    seed,
    onMove: (ply) => {
      if (ply % 5 === 0) self.postMessage({ type: "progress", ply });
    },
  });
  self.postMessage({ type: "done", replay });
};

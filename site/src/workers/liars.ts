/// <reference lib="webworker" />
import { LIARS_LEVELS, simulateGame } from "../../../src/games/liars/simulate";
import type { SimulateArgs } from "../../../src/games/liars/simulate";

// Plays one custom-rules game in the visitor's browser, off the main thread.
self.onmessage = (e: MessageEvent<{ options: SimulateArgs["options"]; seed: number }>) => {
  const { options, seed } = e.data;
  const replay = simulateGame({
    presetId: "custom",
    options,
    dark: LIARS_LEVELS.club,
    light: LIARS_LEVELS.club,
    seed,
    onMove: (ply) => {
      if (ply % 5 === 0) self.postMessage({ type: "progress", ply });
    },
  });
  self.postMessage({ type: "done", replay });
};

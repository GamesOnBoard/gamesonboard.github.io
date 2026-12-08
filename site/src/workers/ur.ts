/// <reference lib="webworker" />
import { UR_LEVELS, simulateGame } from "../../../src/games/ur/simulate";
import type { SimulateArgs } from "../../../src/games/ur/simulate";

// Plays one custom-rules game in the visitor's browser, off the main thread.
self.onmessage = (e: MessageEvent<{ options: SimulateArgs["options"]; seed: number }>) => {
  const { options, seed } = e.data;
  const replay = simulateGame({
    presetId: "custom",
    options,
    dark: UR_LEVELS.club,
    light: UR_LEVELS.club,
    seed,
    onMove: (ply) => {
      if (ply % 5 === 0) self.postMessage({ type: "progress", ply });
    },
  });
  self.postMessage({ type: "done", replay });
};

/// <reference lib="webworker" />
import { SHOGI_LEVELS, simulateGame } from "../../../src/games/shogi/simulate";
import type { SimulateArgs } from "../../../src/games/shogi/simulate";

// Plays one custom-rules game in the visitor's browser, off the main thread.
self.onmessage = (e: MessageEvent<{ options: SimulateArgs["options"]; seed: number }>) => {
  const { options, seed } = e.data;
  const replay = simulateGame({
    presetId: "custom",
    options,
    dark: SHOGI_LEVELS.club,
    light: SHOGI_LEVELS.club,
    seed,
    onMove: (ply) => {
      if (ply % 5 === 0) self.postMessage({ type: "progress", ply });
    },
  });
  self.postMessage({ type: "done", replay });
};

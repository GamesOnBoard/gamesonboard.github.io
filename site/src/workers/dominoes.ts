/// <reference lib="webworker" />
import { DOMINO_LEVELS, simulateGame } from "../../../src/games/dominoes/simulate";
import type { DominoOptions } from "../../../src/games/dominoes/options";

// Plays one custom-rules match in the visitor's browser, off the main thread.
self.onmessage = (e: MessageEvent<{ options: DominoOptions; seed: number }>) => {
  const { options, seed } = e.data;
  const replay = simulateGame({
    presetId: "custom",
    options,
    dark: DOMINO_LEVELS.club,
    light: DOMINO_LEVELS.club,
    seed,
    onMove: (ply) => {
      if (ply % 5 === 0) self.postMessage({ type: "progress", ply });
    },
  });
  self.postMessage({ type: "done", replay });
};

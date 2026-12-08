/// <reference lib="webworker" />
import { BOT_LEVELS, simulateGame } from "../../../src/games/fourrow/simulate";
import type { FourRowOptions } from "../../../src/games/fourrow/options";

// Plays one custom-rules game in the visitor's browser, off the main thread.
self.onmessage = (e: MessageEvent<{ options: FourRowOptions; seed: number }>) => {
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

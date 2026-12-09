/// <reference lib="webworker" />
import { answerWhatIf } from "./what-if";
import { CHESS_LEVELS, simulateGame } from "../../../src/games/chess/simulate";
import type { SimulateArgs } from "../../../src/games/chess/simulate";

// Plays one custom-rules game, or a what-if line from a recorded game, in the
// visitor's browser, off the main thread.
self.onmessage = (e: MessageEvent<{ options: SimulateArgs["options"]; seed: number }>) => {
  if (answerWhatIf(e.data, simulateGame)) return;
  const { options, seed } = e.data;
  const replay = simulateGame({
    presetId: "custom",
    options,
    dark: CHESS_LEVELS.club,
    light: CHESS_LEVELS.club,
    seed,
    onMove: (ply) => {
      if (ply % 5 === 0) self.postMessage({ type: "progress", ply });
    },
  });
  self.postMessage({ type: "done", replay });
};

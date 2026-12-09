/// <reference lib="webworker" />
import { answerWhatIf } from "./what-if";
import { LUDO_LEVELS, simulateGame } from "../../../src/games/ludo/simulate";
import type { LudoOptions } from "../../../src/games/ludo/options";

// Plays one custom-rules game, or a what-if line from a recorded game, in the
// visitor's browser, off the main thread.
self.onmessage = (e: MessageEvent<{ options: LudoOptions; seed: number }>) => {
  if (answerWhatIf(e.data, simulateGame)) return;
  const { options, seed } = e.data;
  const replay = simulateGame({
    presetId: "custom",
    options,
    bots: [LUDO_LEVELS.club, LUDO_LEVELS.club, LUDO_LEVELS.club, LUDO_LEVELS.club],
    seed,
    onMove: (ply) => {
      if (ply % 10 === 0) self.postMessage({ type: "progress", ply });
    },
  });
  self.postMessage({ type: "done", replay });
};

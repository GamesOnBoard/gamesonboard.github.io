/// <reference lib="webworker" />
import { answerWhatIf } from "./what-if";
import { SPADES_LEVELS, simulateGame } from "../../../src/games/spades/simulate";
import type { SpadesOptions } from "../../../src/games/spades/options";

// Plays one custom-rules match in the visitor's browser, off the main thread.
self.onmessage = (e: MessageEvent<{ options: SpadesOptions; seed: number }>) => {
  if (answerWhatIf(e.data, simulateGame)) return;
  const { options, seed } = e.data;
  const L = SPADES_LEVELS;
  const replay = simulateGame({
    presetId: "custom",
    options,
    bots: [L.club, L.club, L.club, L.club],
    seed,
    onMove: (ply) => {
      if (ply % 13 === 0) self.postMessage({ type: "progress", ply });
    },
  });
  self.postMessage({ type: "done", replay });
};

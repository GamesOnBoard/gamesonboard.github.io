/// <reference lib="webworker" />
import { BOT_LEVELS } from "../../../src/bots/mcts";
import { simulateBranch, simulateGame, type Replay } from "../../../src/games/checkers/simulate";
import type { CheckersOptions } from "../../../src/games/checkers/options";

type Request =
  | { type?: "game"; options: CheckersOptions; seed: number }
  | { type: "branch"; replay: Replay; at: number; notation: string; seed: number };

// Plays games in the visitor's browser, off the main thread: a custom-rules
// game, or a what-if line from a recorded game (sent move by move).
self.onmessage = (e: MessageEvent<Request>) => {
  const req = e.data;
  if (req.type === "branch") {
    const replay = simulateBranch({
      replay: req.replay,
      at: req.at,
      notation: req.notation,
      seed: req.seed,
      onMove: (move, index) => self.postMessage({ type: "move", move, index }),
    });
    self.postMessage({ type: "done", replay });
    return;
  }
  const { options, seed } = req;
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

/// <reference lib="webworker" />
import { playLine } from "../../../src/core/runner";

/**
 * Answers a what-if request ({ type: "branch", replay, at, notation, seed })
 * with each move as it is ready, then the finished line. Returns false for
 * other messages (custom-rules games), which the worker handles itself.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function answerWhatIf(data: unknown, simulate: (args: any) => any): boolean {
  const req = data as { type?: string; replay: Parameters<typeof playLine>[1]; at: number; notation: string; seed: number };
  if (req?.type !== "branch") return false;
  const replay = playLine(simulate, req.replay, req.at, req.notation, req.seed, (move, index) => self.postMessage({ type: "move", move, index }));
  self.postMessage({ type: "done", replay });
  return true;
}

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
  // In a web page the bots think for less time than they did when the game was recorded, so a line plays out in seconds.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const quick = (args: any) => simulate({ ...args, dark: brief(args.dark), light: brief(args.light), bots: args.bots?.map(brief) });
  const replay = playLine(quick, req.replay, req.at, req.notation, req.seed, (move, index) => self.postMessage({ type: "move", move, index }));
  self.postMessage({ type: "done", replay });
  return true;
}

/** A search budget a browser can afford: at most 25,000 positions a move. */
function brief<L>(level: L): L {
  const l = level as L & { nodes?: number };
  return l && typeof l.nodes === "number" && l.nodes > 25000 ? { ...l, nodes: 25000 } : level;
}

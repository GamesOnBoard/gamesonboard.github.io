/** Messages between the page and the AI worker. */
export type ToWorker =
  | { type: "load" }
  | { type: "write"; id: number; system: string; user: string };

export type FromWorker =
  | { type: "progress"; progress: number; text: string }
  | { type: "ready"; model: string; loadMs: number }
  | { type: "text"; id: number; text: string; ms: number; tokensPerSec: number | null }
  | { type: "error"; id?: number; message: string };

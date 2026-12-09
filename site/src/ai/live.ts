import type { FromWorker, ToWorker } from "./protocol";

/**
 * Page side of live AI commentary. Starts the model worker only when the
 * visitor opts in, writes one move at a time, and keeps every result so that
 * stepping back and forth never asks twice.
 */

export type AiStatus =
  | { kind: "off" }
  | { kind: "loading"; progress: number; text: string; cached: boolean }
  | { kind: "ready"; model: string; loadMs: number }
  | { kind: "error"; message: string };

export interface AiResult {
  /** Model text after cleaning (may still fail the guardrail). */
  text: string;
  ms: number;
  tokensPerSec: number | null;
}

interface Job {
  key: string;
  system: string;
  user: string;
}

const PREF = "onboard.ai";

/** Whether this browser can run the model, with a reason when it cannot. */
export async function aiSupport(): Promise<{ ok: true } | { ok: false; reason: string }> {
  const gpu = (navigator as Navigator & { gpu?: GPU }).gpu;
  if (!gpu) return { ok: false, reason: "This browser has no WebGPU. It works in recent Chrome and Edge, and in Safari 26 or later." };
  try {
    const adapter = await gpu.requestAdapter();
    if (!adapter) return { ok: false, reason: "WebGPU is turned off or unavailable on this device." };
  } catch {
    return { ok: false, reason: "WebGPU is turned off or unavailable on this device." };
  }
  return { ok: true };
}

export function aiPreferred(): boolean {
  try {
    return localStorage.getItem(PREF) === "on";
  } catch {
    return false;
  }
}

function setPreferred(on: boolean) {
  try {
    if (on) localStorage.setItem(PREF, "on");
    else localStorage.removeItem(PREF);
  } catch {
    // Private modes may block storage; the choice then lasts for this visit.
  }
}

export class LiveAi {
  status: AiStatus = { kind: "off" };
  private worker: Worker | null = null;
  private results = new Map<string, AiResult>();
  private queue: Job[] = [];
  private running: { id: number; key: string } | null = null;
  private nextId = 1;

  constructor(
    private onStatus: (s: AiStatus) => void,
    private onResult: (key: string, r: AiResult) => void,
    private makeWorker: () => Worker = () => new Worker(new URL("./ai-worker.ts", import.meta.url), { type: "module" }),
  ) {}

  get ready(): boolean {
    return this.status.kind === "ready";
  }

  /** Download (or load from cache) and start the model. */
  start(cached = false) {
    if (this.worker) return;
    setPreferred(true);
    this.set({ kind: "loading", progress: 0, text: "Starting…", cached });
    const w = this.makeWorker();
    this.worker = w;
    w.onmessage = (e: MessageEvent<FromWorker>) => this.handle(e.data);
    w.onerror = (e) => this.fail(e.message || "The AI worker stopped.");
    this.send({ type: "load" });
  }

  /** Turn live commentary off for this visit and later ones. The download stays cached. */
  stop() {
    setPreferred(false);
    this.worker?.terminate();
    this.worker = null;
    this.queue = [];
    this.running = null;
    this.set({ kind: "off" });
  }

  cached(key: string): AiResult | undefined {
    return this.results.get(key);
  }

  /**
   * Ask for these moves, most wanted first (the move on screen, then the next
   * ones). Anything asked for earlier and not yet started is dropped.
   */
  want(jobs: Job[]) {
    this.queue = jobs.filter((j) => !this.results.has(j.key) && j.key !== this.running?.key);
    this.pump();
  }

  private pump() {
    if (!this.ready || this.running || this.queue.length === 0) return;
    const job = this.queue.shift()!;
    const id = this.nextId++;
    this.running = { id, key: job.key };
    this.send({ type: "write", id, system: job.system, user: job.user });
  }

  private handle(m: FromWorker) {
    if (m.type === "progress") {
      const cached = this.status.kind === "loading" && this.status.cached;
      this.set({ kind: "loading", progress: m.progress, text: m.text, cached });
    } else if (m.type === "ready") {
      this.set({ kind: "ready", model: m.model, loadMs: m.loadMs });
      this.pump();
    } else if (m.type === "text") {
      const key = this.running?.id === m.id ? this.running.key : null;
      this.running = null;
      if (key) {
        const r = { text: m.text, ms: m.ms, tokensPerSec: m.tokensPerSec };
        this.results.set(key, r);
        this.onResult(key, r);
      }
      this.pump();
    } else if (m.id !== undefined) {
      // One move failed: skip it (the template text stays) and carry on.
      const key = this.running?.key;
      this.running = null;
      if (key) {
        const r = { text: "", ms: 0, tokensPerSec: null };
        this.results.set(key, r);
        this.onResult(key, r);
      }
      this.pump();
    } else {
      this.fail(m.message);
    }
  }

  private fail(message: string) {
    // Do not retry on the next visit: the visitor can turn it on again.
    setPreferred(false);
    this.worker?.terminate();
    this.worker = null;
    this.queue = [];
    this.running = null;
    this.set({ kind: "error", message });
  }

  private send(m: ToWorker) {
    this.worker?.postMessage(m);
  }

  private set(s: AiStatus) {
    this.status = s;
    this.onStatus(s);
  }
}

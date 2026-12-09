/// <reference lib="webworker" />
import { CreateMLCEngine, type MLCEngine } from "@mlc-ai/web-llm";
import { AI_MODEL } from "./models";
import type { FromWorker, ToWorker } from "./protocol";

// Runs the language model off the main thread, so the board stays smooth.
// This file (and WebLLM with it) is only downloaded once a visitor turns on
// live commentary. Model files come from Hugging Face and are kept in the
// browser's cache, so later visits load without downloading again.

let engine: MLCEngine | null = null;
const post = (m: FromWorker) => self.postMessage(m);

async function load() {
  const started = performance.now();
  const gpu = (navigator as Navigator & { gpu?: GPU }).gpu;
  const adapter = gpu ? await gpu.requestAdapter() : null;
  if (!adapter) throw new Error("WebGPU is not available");
  const model = adapter.features.has("shader-f16") ? AI_MODEL.f16 : AI_MODEL.f32;
  engine = await CreateMLCEngine(model, {
    initProgressCallback: (r) => post({ type: "progress", progress: r.progress, text: r.text }),
  });
  post({ type: "ready", model, loadMs: Math.round(performance.now() - started) });
}

async function write(id: number, system: string, user: string) {
  if (!engine) throw new Error("model not loaded");
  const started = performance.now();
  const reply = await engine.chat.completions.create({
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    temperature: 0.4,
    top_p: 0.9,
    max_tokens: 110,
    extra_body: { enable_thinking: false },
  });
  const text = reply.choices[0]?.message?.content ?? "";
  const speed = (reply.usage as { extra?: { decode_tokens_per_s?: number } } | undefined)?.extra?.decode_tokens_per_s;
  post({ type: "text", id, text, ms: Math.round(performance.now() - started), tokensPerSec: speed ? Math.round(speed) : null });
}

// One job at a time: WebLLM's engine is not re-entrant.
let chain: Promise<void> = Promise.resolve();
self.onmessage = (e: MessageEvent<ToWorker>) => {
  const msg = e.data;
  chain = chain.then(async () => {
    try {
      if (msg.type === "load") await load();
      else await write(msg.id, msg.system, msg.user);
    } catch (err) {
      post({ type: "error", id: msg.type === "write" ? msg.id : undefined, message: err instanceof Error ? err.message : String(err) });
    }
  });
};

import { afterEach, describe, expect, it, vi } from "vitest";

/** A bare page: just enough of window/document for site/src/analytics.ts. */
function fakePage(withScript: boolean) {
  const calls: Array<{ path: string; title?: string; event?: boolean }> = [];
  vi.stubGlobal("document", { querySelector: () => (withScript ? {} : null) });
  vi.stubGlobal("window", { goatcounter: { count: (v: (typeof calls)[0]) => calls.push(v) }, setInterval, clearInterval });
  return calls;
}

describe("analytics", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("sends each event once per page view, as a GoatCounter event", async () => {
    const calls = fakePage(true);
    const { track } = await import("../site/src/analytics");
    track("play/checkers", "Played a replay: Checkers");
    track("play/checkers", "Played a replay: Checkers");
    track("strategy/checkers");
    expect(calls).toEqual([
      { path: "play/checkers", title: "Played a replay: Checkers", event: true },
      { path: "strategy/checkers", title: "strategy/checkers", event: true },
    ]);
  });

  it("does nothing and shows no privacy line without the script", async () => {
    const calls = fakePage(false);
    const { track, privacyNote } = await import("../site/src/analytics");
    track("play/checkers");
    expect(calls).toEqual([]);
    expect(privacyNote()).toBe("");
  });
});

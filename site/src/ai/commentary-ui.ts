import { AI_SYSTEM_PROMPT, aiUserPrompt, cleanAiText, type AiCommentary } from "../../../src/core/ai";
import type { BasePacket, MoveText, StrategyTag } from "../../../src/core/packet";
import { aiPreferred, aiSupport, LiveAi, type AiResult, type AiStatus } from "./live";
import { AI_MODEL } from "./models";

/** One move the commentary card may ask the model about. */
export interface AiMove<P extends BasePacket> {
  key: string;
  packet: P;
  text: MoveText;
  tags: StrategyTag[];
}

export interface AiCard<P extends BasePacket> {
  /**
   * The card now shows `current` (null at the start position). `upcoming`
   * are the next moves, written ahead so Play does not wait. `suffix` is
   * appended to the shown text (e.g. the game result on the last move).
   */
  show(current: AiMove<P> | null, upcoming: AiMove<P>[], suffix: string): void;
}

const $ = (id: string) => document.getElementById(id) as HTMLElement;

/**
 * Live AI commentary on the commentary card: an opt-in pill, a short consent
 * panel with the download size, and model text that replaces the template
 * sentence once it passes the game's guardrail. Without WebGPU, or until the
 * visitor opts in, nothing downloads and the template text stays.
 */
export function mountAiCommentary<P extends BasePacket>(
  ai: AiCommentary<P>,
  names: readonly string[],
  count: (action: string, label: string) => void,
): AiCard<P> {
  const btn = $("ai-btn");
  const panel = $("ai-panel");
  const note = $("ai-note");
  const std = $("ai-std");
  const COMPARE = "onboard.ai.compare";
  let compare = (() => {
    try {
      return localStorage.getItem(COMPARE) === "on";
    } catch {
      return false;
    }
  })();
  const what = $("what");
  btn.hidden = false;

  let shown: { move: AiMove<P>; suffix: string; facts: string[] } | null = null;
  let support: { ok: true } | { ok: false; reason: string } | null = null;

  const live = new LiveAi(renderStatus, (key) => {
    if (shown && shown.move.key === key) renderMove();
  });

  function factsOf(m: AiMove<P>): string[] {
    return ai.facts(m.packet, m.text, m.tags, names);
  }

  function job(m: AiMove<P>) {
    return { key: m.key, system: AI_SYSTEM_PROMPT, user: aiUserPrompt(factsOf(m)) };
  }

  /** The text to show for a model result, or why it was not shown. */
  function judge(r: AiResult, m: AiMove<P>, facts: string[]): { text: string } | { problem: string; rejected: string } {
    const text = cleanAiText(r.text);
    if (!text) return { problem: "no text", rejected: "" };
    const problems = ai.check(text, m.packet, facts);
    if (problems.length > 0) {
      console.info("[OnBoard AI] kept the standard text:", problems.join("; "), "|", text);
      return { problem: problems[0], rejected: text };
    }
    return { text };
  }

  /** A small link in the note that shows or hides the other version underneath. */
  function compareToggle() {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "link-btn ai-compare";
    b.textContent = compare ? "Hide comparison" : "Compare";
    b.onclick = () => {
      compare = !compare;
      try {
        if (compare) localStorage.setItem(COMPARE, "on");
        else localStorage.removeItem(COMPARE);
      } catch {
        // Storage may be blocked; the choice then lasts for this visit.
      }
      if (compare) count("ai-compare", "Compared AI and standard text");
      renderMove();
    };
    note.append(" · ", b);
  }

  function showOther(label: string, text: string) {
    if (!compare || !text) return;
    std.hidden = false;
    std.innerHTML = "<b></b> <span></span>";
    std.querySelector("b")!.textContent = label;
    std.querySelector("span")!.textContent = text;
  }

  function renderMove() {
    note.hidden = true;
    note.className = "ai-note";
    std.hidden = true;
    delete what.dataset.ai;
    if (!shown || !live.ready) return;
    const { move, suffix, facts } = shown;
    const r = live.cached(move.key);
    note.hidden = false;
    if (!r) {
      note.textContent = "✦ The AI coach is writing…";
      note.classList.add("pending");
      return;
    }
    const verdict = judge(r, move, facts);
    if ("text" in verdict) {
      what.textContent = verdict.text + suffix;
      what.classList.add("ai-written");
      const speed = r.tokensPerSec ? `, ${r.tokensPerSec} tokens/s` : "";
      what.dataset.ai = "shown";
      note.textContent = `✦ Written live by ${AI_MODEL.name} in your browser, from the engine's facts · ${(r.ms / 1000).toFixed(1)} s`;
      note.title = `Took ${(r.ms / 1000).toFixed(1)} s${speed}`;
      compareToggle();
      showOther("Standard text:", move.text.what + suffix);
    } else {
      what.dataset.ai = "rejected";
      note.textContent = "✦ Standard text shown: the AI's version did not match the facts.";
      note.title = verdict.problem;
      note.classList.add("kept");
      compareToggle();
      showOther(`AI's version (not shown: ${verdict.problem}):`, verdict.rejected);
    }
  }

  function renderStatus(s: AiStatus) {
    btn.classList.toggle("on", s.kind === "ready");
    btn.classList.toggle("busy", s.kind === "loading");
    btn.setAttribute("aria-pressed", String(s.kind === "ready"));
    if (s.kind === "loading") btn.textContent = `✦ ${Math.round(s.progress * 100)}%`;
    else if (s.kind === "ready") btn.textContent = "✦ AI coach on";
    else btn.textContent = "✦ AI coach";
    if (s.kind === "ready") panel.hidden = true;
    if (!panel.hidden) renderPanel();
    if (s.kind === "ready") {
      count("ai-ready", "Live AI loaded");
      if (shown) live.want([job(shown.move)]);
    }
    renderMove();
  }

  function renderPanel() {
    const s = live.status;
    panel.innerHTML = "";
    const p = (text: string, cls = "") => {
      const el = document.createElement("p");
      el.textContent = text;
      if (cls) el.className = cls;
      panel.appendChild(el);
      return el;
    };
    const button = (text: string, primary: boolean, onClick: () => void) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = text;
      b.className = primary ? "primary" : "ghost-btn";
      b.onclick = onClick;
      row.appendChild(b);
      return b;
    };
    const head = document.createElement("strong");
    head.textContent = "Live AI coach (beta)";
    panel.appendChild(head);
    const row = document.createElement("div");
    row.className = "ai-actions";

    if (s.kind === "ready") {
      p(`${AI_MODEL.name} is running in your browser. It rewrites each move's facts as a coach would say them. If its words don't match the facts, you see the standard text instead.`);
      button("Turn off", false, () => {
        live.stop();
        panel.hidden = true;
        restoreTemplate();
      });
      button("Close", true, () => (panel.hidden = true));
    } else if (s.kind === "loading") {
      p(s.cached ? "Loading the AI from your browser's storage…" : `Downloading the AI model (${AI_MODEL.downloadLabel}). This happens once; next time it loads from your browser's storage.`);
      const bar = document.createElement("div");
      bar.className = "ai-progress";
      bar.innerHTML = "<i></i>";
      (bar.firstChild as HTMLElement).style.width = `${Math.round(s.progress * 100)}%`;
      panel.appendChild(bar);
      p(s.text, "ai-small");
      button("Cancel", false, () => {
        live.stop();
        panel.hidden = true;
      });
    } else if (support && !support.ok) {
      p(`${support.reason} The standard commentary works everywhere, so nothing is missing from the game.`);
      button("Close", true, () => (panel.hidden = true));
    } else {
      if (s.kind === "error") {
        const offline = /fetch|network/i.test(s.message);
        p(offline ? "The AI model could not be downloaded. Check your connection and try again." : `The AI could not start on this device (${s.message}).`, "ai-error");
      }
      p(
        `Let a small AI model (${AI_MODEL.name}) talk you through each move, built only from the game engine's facts. It runs entirely on your device: nothing you watch is sent anywhere.`,
      );
      const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
      p(
        `One-time download: ${AI_MODEL.downloadLabel}${saveData ? " (your browser is in data-saver mode)" : ""}. Best on a recent laptop; use Wi-Fi.`,
        "ai-small",
      );
      button(`Download ${AI_MODEL.downloadLabel} and turn on`, true, () => {
        count("ai-on", "Turned on live AI");
        live.start(false);
      });
      button("Not now", false, () => (panel.hidden = true));
    }
    panel.appendChild(row);
  }

  function restoreTemplate() {
    if (!shown) return;
    what.textContent = shown.move.text.what + shown.suffix;
    what.classList.remove("ai-written");
    note.hidden = true;
    std.hidden = true;
  }

  btn.onclick = async () => {
    if (!panel.hidden) {
      panel.hidden = true;
      return;
    }
    support ??= await aiSupport();
    renderPanel();
    panel.hidden = false;
  };

  // Visitors who turned it on before get it back without asking again (loaded
  // from the browser's cache), as long as WebGPU is still there.
  if (aiPreferred()) {
    void aiSupport().then((s) => {
      support = s;
      if (s.ok) live.start(true);
    });
  }

  return {
    show(current, upcoming, suffix) {
      what.classList.remove("ai-written");
      shown = current ? { move: current, suffix, facts: factsOf(current) } : null;
      if (live.ready) live.want([...(current ? [current] : []), ...upcoming].map(job));
      renderMove();
    },
  };
}

import { COPYRIGHT } from "../copyright";
import { privacyNote } from "../analytics";
/** The viewer's page markup, shared by every game page. */
export function mountShell(title: string): void {
  const privacy = privacyNote();
  const legal = `<div class="drawer-legal"><p>${COPYRIGHT}</p>${privacy ? `<p>${privacy}</p>` : ""}</div>`;
  document.body.innerHTML = `
    <header class="top">
      <a class="brand" href="./index.html" title="Back to the game library"><span class="logo" aria-hidden="true"></span>OnBoard</a>
      <nav class="top-actions" aria-label="Page">
        <a class="shelf-link" href="./index.html">All games</a>
        <button id="guide-btn" type="button" class="rules-btn ghost" aria-controls="drawer" aria-expanded="false">Strategy</button>
        <button id="rules-btn" type="button" class="rules-btn" aria-controls="drawer" aria-expanded="false">Rules</button>
      </nav>
    </header>

    <main>
      <div class="game-bar">
        <div class="intro">
          <h1 id="title"></h1>
          <p id="game-meta" class="game-meta"></p>
        </div>
        <div class="toolbar" role="group" aria-label="Rules and game">
          <div id="presets" class="presets" role="tablist" aria-label="Rules"></div>
          <select id="game-select" aria-label="Game"></select>
        </div>
      </div>
      <div id="whatif-bar" class="whatif-bar" hidden>
        <span class="whatif-label">What-if</span>
        <span id="whatif-text" class="whatif-text"></span>
        <button id="whatif-back" type="button" class="whatif-back">Back to the real game</button>
      </div>

      <section class="stage">
        <div class="table">
          <div class="seat-row" id="seats-top"></div>

          <div class="board-frame">
            <div id="board" class="board" aria-label="Board"></div>
          </div>

          <div class="seat-row" id="seats-bottom"></div>

          <div class="transport">
            <div class="controls">
              <button id="btn-first" type="button" title="Start" aria-label="Start">⏮</button>
              <button id="btn-prev" type="button" title="Previous move (←)" aria-label="Previous move">◀</button>
              <button id="btn-play" type="button" class="primary" title="Play / pause (space)">▶ Play</button>
              <button id="btn-next" type="button" title="Next move (→)" aria-label="Next move">▶</button>
              <button id="btn-last" type="button" title="End" aria-label="End">⏭</button>
            </div>
            <div class="scrub-wrap">
              <input id="scrub" type="range" min="0" max="0" value="0" aria-label="Move" />
              <span id="move-count" class="move-count" aria-hidden="true"></span>
            </div>
            <button id="btn-key" type="button" class="key" title="Jump to the next key moment, where you can try other moves">Next key moment</button>
          </div>
        </div>

        <aside class="side">
          <div id="bubble" class="bubble" aria-live="polite">
            <div class="thinking" id="thinking" hidden><span></span><span></span><span></span></div>
            <div id="bubble-body">
              <div class="bubble-head">
                <span id="bubble-who" class="who"></span>
                <span id="bubble-key" class="key-badge" hidden>Key moment</span>
                <button id="ai-btn" type="button" class="ai-btn" aria-controls="ai-panel" aria-pressed="false" hidden>✦ AI coach</button>
              </div>
              <div id="ai-panel" class="ai-panel" hidden></div>
              <p id="what" class="what"></p>
              <p id="insight" class="insight"></p>
              <p id="ai-note" class="ai-note" hidden></p>
              <p id="ai-std" class="ai-std" hidden></p>
              <div class="part" id="part-strategy">
                <h2>Strategy</h2>
                <div id="tags" class="tags"></div>
                <div id="guide-links" class="guide-links"></div>
                <p id="smart" class="smart"></p>
                <div id="options" class="options"></div>
              </div>
              <details class="rules-in-play" id="rules-in-play">
                <summary><span>Rules in play</span><span id="rules-count" class="count"></span></summary>
                <p id="why" class="why"></p>
                <div id="why-rules" class="rule-items"></div>
                <button id="open-rules" type="button" class="link-btn">Open the full rulebook</button>
              </details>
            </div>
          </div>

          <div class="meter panel" aria-label="Who is ahead, by the bots' estimates">
            <div class="meter-labels" id="meter-labels"></div>
            <div class="meter-track" id="meter-track"></div>
          </div>

          <details class="panel">
            <summary>All moves</summary>
            <ol id="movelist" class="movelist"></ol>
          </details>
        </aside>
      </section>
    </main>

    <div id="backdrop" class="backdrop" hidden></div>
    <aside id="drawer" class="drawer" aria-label="Rules and strategy" aria-hidden="true">
      <div class="drawer-head">
        <div class="drawer-tabs" role="tablist" aria-label="Drawer">
          <button id="tab-rules" type="button" role="tab" aria-controls="pane-rules" aria-selected="true" class="active">Rules</button>
          <button id="tab-guide" type="button" role="tab" aria-controls="pane-guide" aria-selected="false">Strategy</button>
        </div>
        <button id="drawer-close" type="button" class="drawer-close" aria-label="Close">✕</button>
      </div>
      <div class="drawer-body" id="pane-guide" role="tabpanel" aria-labelledby="tab-guide" hidden>
        <h2 class="pane-title">How to play well</h2>
        <p id="guide-intro" class="preset-desc"></p>
        <div id="guide-list" class="rules-list"></div>
        <section class="house guide-sources">
          <h3>Sources</h3>
          <p class="drawer-note">Everything above is written in our own words. Ideas and facts come from these sources.</p>
          <ul id="guide-sources" class="source-list"></ul>
        </section>
        ${legal}
      </div>
      <div class="drawer-body" id="pane-rules" role="tabpanel" aria-labelledby="tab-rules">
        <h2 id="rules-title" class="pane-title">The rules</h2>
        <p id="preset-desc" class="preset-desc"></p>
        <div id="rules-list" class="rules-list"></div>
        <section class="house" id="bot-note-box">
          <h3>How the bots play</h3>
          <p id="bot-note" class="drawer-note"></p>
        </section>
        <section class="house">
          <h3>House rules</h3>
          <p class="drawer-note">Flip single rules and watch the bots play a new game with them.</p>
          <div id="switches" class="switches"></div>
          <div class="custom-run">
            <button id="custom-run" type="button" class="primary">Play a new game with these rules</button>
            <span id="custom-status" class="drawer-note"></span>
          </div>
        </section>
        <p class="drawer-note foot-note">Rules are summarized in our own words. Every sentence under a move is built from the game engine's facts and the bots' own search; no chatbot writes them.</p>
        ${legal}
      </div>
    </aside>`;
  document.getElementById("title")!.textContent = title;
}

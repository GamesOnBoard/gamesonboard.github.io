// Runs inside the page. Engine-agnostic: called from Playwright (Chromium) and Selenium (WebKitGTK).
// Usage: window.__qa({ custom: bool }) -> Promise<result>
window.__qa = async function (opts) {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const $ = (id) => document.getElementById(id);
  const issues = [];
  const note = (s) => { if (!issues.includes(s)) issues.push(s); };
  const waitFor = async (fn, ms, what) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { try { if (fn()) return true; } catch (e) {} await sleep(50); }
    note("timeout: " + what); return false;
  };
  const vw = () => document.documentElement.clientWidth;
  const checkLayout = (where) => {
    const sw = document.documentElement.scrollWidth;
    if (sw > vw() + 1) {
      // find widest offenders
      const offenders = [];
      for (const el of document.querySelectorAll("body *")) {
        const r = el.getBoundingClientRect();
        if (r.right > vw() + 1 && r.width > 0 && !el.closest("#drawer")) offenders.push((el.id || el.className || el.tagName) + "@" + Math.round(r.right));
        if (offenders.length > 4) break;
      }
      note(`horizontal overflow (${where}): scrollWidth ${sw} > ${vw()} [${offenders.join(", ")}]`);
    }
    const b = $("board").getBoundingClientRect();
    if (b.width < 50 || b.height < 50) note(`board too small (${where}): ${Math.round(b.width)}x${Math.round(b.height)}`);
    if (b.left < -1 || b.right > vw() + 1) note(`board off screen (${where}): ${Math.round(b.left)}..${Math.round(b.right)}`);
    if ($("board").childElementCount === 0) note(`board empty (${where})`);
  };
  const click = (id) => { const el = $(id); if (!el) return note("missing #" + id); el.click(); };
  const scrub = $("scrub");
  const sweep = async (where) => {
    const max = Number(scrub.max);
    for (let i = 0; i <= max; i++) {
      scrub.value = String(i);
      scrub.dispatchEvent(new Event("input", { bubbles: true }));
      if ($("board").childElementCount === 0) note(`board empty at step ${i} (${where})`);
      if (!$("what").textContent && !$("thinking").hidden === false) note(`empty commentary at step ${i} (${where})`);
      if (i % 25 === 0) await sleep(0);
    }
    return max;
  };

  await waitFor(() => $("game-meta") && $("game-meta").textContent.length > 0, 15000, "first replay loads");
  checkLayout("start");
  const presets = Array.from($("presets").querySelectorAll("button"));
  let steps = 0, replays = 0;
  for (let pi = 0; pi < presets.length; pi++) {
    presets[pi].click();
    await waitFor(() => $("presets").querySelectorAll("button")[pi].classList.contains("active") && !$("game-select").disabled && $("game-select").options.length > 0, 15000, "preset " + pi + " loads");
    await sleep(100);
    const sel = $("game-select");
    const n = sel.options.length;
    for (let gi = 0; gi < n; gi++) {
      sel.value = String(gi);
      sel.dispatchEvent(new Event("change", { bubbles: true }));
      await sleep(20);
      const max = await sweep(`preset ${pi} game ${gi}`);
      steps += max;
      replays++;
      // The link in the address bar must catch up once the slider stops (Safari throttles replaceState).
      if (gi === 0) { await sleep(400); if (!location.hash.endsWith("move=" + max)) note(`address bar link stale after sweep: ${location.hash} (expected move=${max})`); }
    }
  }
  // Controls on the first preset, first game.
  presets[0].click();
  await sleep(300);
  click("btn-first");
  if ($("scrub").value !== "0") note("Start button did not go to 0");
  click("btn-next"); await sleep(700);
  if ($("scrub").value !== "1") note("Next button did not step (scrub=" + $("scrub").value + ")");
  click("btn-prev");
  if ($("scrub").value !== "0") note("Prev button did not step back");
  click("btn-last");
  if ($("scrub").value !== $("scrub").max) note("End button did not reach the end");
  click("btn-first");
  const noKeys = $("btn-key").disabled;
  if (noKeys && !/No key moments/.test($("btn-key").textContent)) note("key-moment button disabled at the start: " + $("btn-key").textContent);
  click("btn-key"); await sleep(50);
  if (!noKeys && $("scrub").value === "0") note("Next key moment did nothing");
  if ($("scrub").value === $("scrub").max && Number($("scrub").max) > 0 && !$("btn-key").disabled) note("Next key moment jumped to the end");
  click("btn-first");
  click("btn-play"); await sleep(1200);
  if (!/Pause/.test($("btn-play").textContent)) note("Play button did not switch to Pause");
  await sleep(2600);
  if (Number($("scrub").value) < 1) note("Play did not advance");
  click("btn-play");
  if (!/Play/.test($("btn-play").textContent)) note("Pause did not stop");
  checkLayout("after controls");
  // Keyboard
  document.body.focus();
  const before = Number($("scrub").value);
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }));
  if (before > 0 && Number($("scrub").value) !== before - 1) note("ArrowLeft did not step back");
  // Commentary details
  const rip = $("rules-in-play"); rip.open = true; await sleep(50);
  if ($("why-rules").getBoundingClientRect().height === 0 && $("why-rules").childElementCount > 0) note("rules-in-play did not open");
  rip.open = false;
  // Drawer: rules
  click("rules-btn"); await sleep(450);
  const dr = $("drawer").getBoundingClientRect();
  if (!$("drawer").classList.contains("open")) note("rules drawer did not open");
  if (dr.left < -1 || dr.right > vw() + 1 || dr.width < 200) note(`drawer misplaced: ${Math.round(dr.left)}..${Math.round(dr.right)} of ${vw()}`);
  if ($("rules-list").childElementCount === 0) note("rules list empty");
  const acc = $("rules-list").querySelector("details");
  if (acc) { acc.querySelector("summary").click(); await sleep(50); if (!acc.open) note("rule accordion did not open on click"); }
  // A switch toggles
  const sw = $("switches").querySelector("label.switch");
  if (sw) { const inp = sw.querySelector("input"); const was = inp.checked; sw.querySelector(".switch-name").click(); await sleep(30); if (inp.checked === was) note("clicking a switch label did not toggle it"); sw.querySelector(".switch-name").click(); }
  // Drawer: strategy tab
  click("tab-guide"); await sleep(50);
  if ($("pane-guide").hidden) note("strategy tab did not show");
  const gacc = $("guide-list").querySelector("details");
  if (gacc) { gacc.querySelector("summary").click(); await sleep(50); if (!gacc.open) note("guide accordion did not open"); }
  else note("guide list empty");
  // Drawer scrolls if content is long
  const body = $("pane-guide");
  if (body.scrollHeight > body.clientHeight + 5) { body.scrollTop = 200; await sleep(30); if (body.scrollTop === 0) note("drawer body does not scroll"); }
  click("drawer-close"); await sleep(450);
  if ($("drawer").classList.contains("open")) note("drawer did not close");
  const dr2 = $("drawer").getBoundingClientRect();
  if (dr2.left < vw() - 2) note(`closed drawer still on screen: left ${Math.round(dr2.left)} of ${vw()}`);
  // Guide link from a move
  click("btn-last"); await sleep(50);
  for (let i = 0; i < 40 && !$("guide-links").querySelector("button"); i++) click("btn-prev");
  const gl = $("guide-links").querySelector("button");
  if (gl) { gl.click(); await sleep(700); if (!$("drawer").classList.contains("open") || $("pane-guide").hidden) note("guide link did not open the strategy tab"); click("drawer-close"); await sleep(400); }
  // Custom game in the worker
  let custom = null;
  if (opts && opts.custom) {
    click("rules-btn"); await sleep(400);
    const t0 = Date.now();
    click("custom-run");
    const ok = await waitFor(() => /Ready/.test($("custom-status").textContent) || /wrong/.test($("custom-status").textContent), opts.customMs || 120000, "custom game finishes");
    custom = { ok, status: $("custom-status").textContent, ms: Date.now() - t0, moves: $("scrub").max };
    if (/wrong/.test(custom.status)) note("custom game worker failed: " + custom.status);
    if ($("drawer").classList.contains("open")) click("drawer-close");
    await sleep(400);
    if (ok) steps += await sweep("custom game");
  }
  checkLayout("end");
  return { issues, errors: (window.__errs || []).filter((e) => !/fonts\.(googleapis|gstatic)|resource$/.test(e)), allErrors: window.__errs || [], presets: presets.length, replays, steps, custom, vw: vw(), vh: innerHeight };
};

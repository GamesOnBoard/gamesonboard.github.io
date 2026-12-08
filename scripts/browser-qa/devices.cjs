const { chromium, devices } = require('playwright');
const OUT = process.env.QA_OUT || '/tmp/browser-qa'; require('fs').mkdirSync(OUT, { recursive: true });
const fs = require('fs');
const GAMES = "checkers backgammon morris ludo reversi fourrow mancala dots gomoku go halma hearts dominoes ur hex tafl yacht liars eights xiangqi foxgeese chess shogi spades gin".split(" ");
const devName = process.argv[2];
const games = process.argv[3] ? process.argv[3].split(",") : GAMES;
const js = fs.readFileSync(require('path').join(__dirname, 'inpage.js'), 'utf8');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices[devName], deviceScaleFactor: 1 });
  const out = {};
  for (const g of games) {
    const p = await ctx.newPage();
    const pageErrs = [];
    p.on('pageerror', e => pageErrs.push(String(e)));
    await p.goto(`http://localhost:4173/${g}.html`);
    await p.waitForTimeout(800);
    // Real touch taps on key controls first.
    const tapIssues = [];
    const touch = !!devices[devName].hasTouch;
    const tap = async (sel) => { try { await (touch ? p.tap(sel, { timeout: 4000 }) : p.click(sel, { timeout: 4000 })); } catch (e) { tapIssues.push(`tap ${sel}: ${String(e).split('\n')[0]}`); } };
    await p.waitForFunction(() => document.getElementById('game-meta').textContent.length > 0, null, { timeout: 15000 }).catch(() => tapIssues.push('load timeout'));
    await tap('#btn-next'); await p.waitForTimeout(700);
    if (await p.$eval('#scrub', e => e.value) !== '1') tapIssues.push('tap Next did not step');
    if (!(await p.$eval('#btn-key', e => e.disabled))) await tap('#btn-key'); await p.waitForTimeout(100);
    await tap('#rules-btn'); await p.waitForTimeout(500);
    if (!(await p.$eval('#drawer', e => e.classList.contains('open')))) tapIssues.push('tap Rules did not open drawer');
    await tap('#tab-guide'); await p.waitForTimeout(100);
    await tap('#drawer-close'); await p.waitForTimeout(500);
    await tap('#rules-btn'); await p.waitForTimeout(500);
    try { await (touch ? p.tap('#backdrop', { position: { x: 8, y: 300 }, timeout: 4000 }) : p.click('#backdrop', { position: { x: 8, y: 300 }, timeout: 4000 })); } catch (e) { tapIssues.push('tap backdrop: ' + String(e).split('\n')[0]); } await p.waitForTimeout(500);
    if (await p.$eval('#drawer', e => e.classList.contains('open'))) tapIssues.push('tap on backdrop did not close drawer');
    await tap('#rules-in-play summary'); await p.waitForTimeout(100);
    if (!(await p.$eval('#rules-in-play', e => e.open))) tapIssues.push('tap Rules in play did not open');
    // Drag the slider with touch-like input
    const el = await p.$('#scrub');
    await el.scrollIntoViewIfNeeded();
    const box = await el.boundingBox();
    if (box && touch) { await p.touchscreen.tap(box.x + box.width * 0.5, box.y + box.height / 2); await p.waitForTimeout(100);
      const v = await p.$eval('#scrub', e => [e.value, e.max]); if (Math.abs(Number(v[0]) - Number(v[1]) / 2) > Number(v[1]) * 0.1 + 1) tapIssues.push(`tap mid-slider gave ${v[0]}/${v[1]}`); }
    await p.screenshot({ path: `${OUT}/${devName.replace(/\s+/g, '_')}-${g}.png` });
    await p.evaluate(js);
    const r = await p.evaluate(() => window.__qa({ custom: false }));
    r.tapIssues = tapIssues; r.pageErrs = pageErrs;
    out[g] = r;
    console.log(g, JSON.stringify({ issues: r.issues, tap: tapIssues, errors: r.errors, pageErrs, replays: r.replays, steps: r.steps, vw: r.vw }));
    await p.close();
  }
  fs.writeFileSync(`${OUT}/out-${devName.replace(/\s+/g, '_')}.json`, JSON.stringify(out, null, 1));
  await b.close();
})();

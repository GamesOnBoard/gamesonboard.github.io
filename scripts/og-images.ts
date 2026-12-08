/**
 * Draws the social preview images (1200x630 JPEG) in site/public/og/: one per game
 * page, each with a real mid-game board from that game's sample replay, and
 * one for the library.
 *
 *   npm run build && npm run og-images
 *
 * Needs Playwright with Chromium, which is not a project dependency:
 * install it globally (npm i -g playwright && npx playwright install chromium).
 * Rerun after a board's look or a sample replay changes, and commit the PNGs.
 */
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { GAMES, LIBRARY, type PageSeo } from "../site/seo/pages";

const require = createRequire(import.meta.url);
// Typed loosely on purpose: Playwright is not installed as a project dependency.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const { chromium } = require("playwright") as { chromium: any };

const PORT = 4179;
const BASE = `http://localhost:${PORT}/`;
const OUT = resolve(import.meta.dirname, "../site/public/og");

/** How far into the sample game the preview board is taken from. */
const AT = 0.55;

const TAGLINE: Record<string, string> = {
  hearts: "Watch four bots play with open hands. Every card explained.",
  ludo: "Watch four bots race home. Every move explained.",
};

function card(p: PageSeo, img: string, kind: "board" | "shelf"): string {
  const big = p.game || "Learn board games by watching bots play";
  const sub = p.game ? (TAGLINE[p.id] ?? "Watch two bots play a full game. Every move explained.") : "12 classic games. Every move explained in plain language. Free.";
  return `<!doctype html><html><head><style>
    * { box-sizing: border-box; margin: 0; }
    body { width: 1200px; height: 630px; overflow: hidden; font-family: "Inter Tight", Inter, "Helvetica Neue", Arial, sans-serif;
      background: radial-gradient(ellipse at 70% 45%, #1d4a3b 0%, #0f2a22 62%, #0a1d17 100%); color: #f6f1e7; display: flex; align-items: center; }
    .text { width: ${kind === "board" ? 520 : 440}px; padding: 0 0 0 72px; flex: none; }
    .brand { display: flex; align-items: center; gap: 12px; font-size: 30px; font-weight: 700; letter-spacing: 0.2px; }
    .logo { width: 30px; height: 30px; border-radius: 50%; background: #e5484d; box-shadow: inset 0 0 0 7px #0f2a22, 0 0 0 3px #e5484d; }
    .kicker { margin-top: 64px; font-size: 26px; font-weight: 600; color: #e5484d; text-transform: uppercase; letter-spacing: 2px; }
    h1 { margin-top: 10px; font-size: ${!p.game || p.game.length <= 8 ? 72 : p.game.length <= 12 ? 60 : 56}px; line-height: 1.04; font-weight: 700; }
    .lib h1 { font-size: 50px; }
    p { margin-top: 22px; font-size: 27px; line-height: 1.35; color: rgba(246, 241, 231, 0.78); }
    .pic { flex: 1; display: flex; align-items: center; justify-content: center; height: 630px; padding: 36px 48px 36px 24px; }
    .pic img { max-width: 100%; max-height: 100%; border-radius: 14px; box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55); }
  </style></head><body class="${p.game ? "game" : "lib"}">
    <div class="text">
      <div class="brand"><span class="logo"></span>OnBoard</div>
      ${p.game ? `<div class="kicker">How to play</div>` : `<div class="kicker">Game library</div>`}
      <h1>${big}</h1>
      <p>${sub}</p>
    </div>
    <div class="pic"><img src="${img}"></div>
  </body></html>`;
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const server = spawn("npx", ["vite", "preview", "site", "--port", String(PORT), "--strictPort"], { stdio: "ignore" });
  try {
    await waitFor(BASE);
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1500, height: 1000 }, deviceScaleFactor: 2 });
    const cardPage = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });

    for (const g of GAMES) {
      await page.goto(`${BASE}${g.id}.html`);
      await page.waitForFunction(() => Number((document.getElementById("scrub") as HTMLInputElement).max) > 0);
      await page.evaluate((at: number) => {
        const s = document.getElementById("scrub") as HTMLInputElement;
        s.value = String(Math.round(Number(s.max) * at));
        s.dispatchEvent(new Event("input"));
      }, AT);
      await page.waitForTimeout(900);
      const shot = await page.locator(".board-frame").screenshot();
      await cardPage.setContent(card(g, `data:image/png;base64,${shot.toString("base64")}`, "board"));
      await cardPage.waitForLoadState("load");
      writeFileSync(resolve(OUT, `${g.id}.jpg`), await cardPage.screenshot({ type: "jpeg", quality: 88 }));
      console.log(`og/${g.id}.jpg`);
    }

    await page.goto(BASE);
    await page.waitForTimeout(500);
    const shelf = await page.locator(".boxes").screenshot();
    await cardPage.setContent(card(LIBRARY, `data:image/png;base64,${shelf.toString("base64")}`, "shelf"));
    await cardPage.waitForLoadState("load");
    writeFileSync(resolve(OUT, "index.jpg"), await cardPage.screenshot({ type: "jpeg", quality: 88 }));
    console.log("og/index.jpg");
    await browser.close();
  } finally {
    server.kill();
  }
}

async function waitFor(url: string) {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`preview server did not start at ${url}`);
}

await main();

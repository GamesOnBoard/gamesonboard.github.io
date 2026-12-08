import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { ALL_PAGES, GAMES, imageUrl, pageUrl } from "../site/seo/pages";

const SITE = resolve(import.meta.dirname, "../site");

describe("search and social metadata", () => {
  it("covers every HTML page and nothing else", () => {
    const pages = readdirSync(SITE).filter((f) => f.endsWith(".html")).map((f) => f.replace(/\.html$/, ""));
    expect(ALL_PAGES.map((p) => p.id).sort()).toEqual(pages.sort());
  });

  it("has a preview image for every page", () => {
    const images = readdirSync(resolve(SITE, "public/og"));
    for (const p of ALL_PAGES) expect(images).toContain(imageUrl(p.id).split("/").pop());
  });

  it("keeps titles and descriptions unique and short enough to show whole", () => {
    expect(new Set(ALL_PAGES.map((p) => p.title)).size).toBe(ALL_PAGES.length);
    expect(new Set(ALL_PAGES.map((p) => p.description)).size).toBe(ALL_PAGES.length);
    for (const p of ALL_PAGES) {
      expect(p.title.length, p.title).toBeLessThanOrEqual(65);
      expect(p.description.length, p.id).toBeGreaterThan(90);
      expect(p.description.length, p.id).toBeLessThanOrEqual(160);
    }
  });

  it("uses the trademark-safe game names", () => {
    for (const p of ALL_PAGES) expect(`${p.title} ${p.description}`).not.toMatch(/parcheesi|connect four|othello|scrabble|monopoly/i);
  });

  it("builds absolute URLs on the case-sensitive Pages path", () => {
    expect(pageUrl("index")).toBe("https://bharat-goel.github.io/OnBoard/");
    expect(pageUrl(GAMES[0].id)).toBe("https://bharat-goel.github.io/OnBoard/checkers.html");
  });
});

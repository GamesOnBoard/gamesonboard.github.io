import { COPYRIGHT } from "../src/copyright";
import { basename } from "node:path";
import type { Plugin } from "vite";
import { backgammon } from "../src/games/backgammon";
import { checkers } from "../src/games/checkers";
import { dots } from "../src/games/dots";
import { fourrow } from "../src/games/fourrow";
import { go } from "../src/games/go";
import { gomoku } from "../src/games/gomoku";
import { halma } from "../src/games/halma";
import { hearts } from "../src/games/hearts";
import { ludo } from "../src/games/ludo";
import { mancala } from "../src/games/mancala";
import { morris } from "../src/games/morris";
import { reversi } from "../src/games/reversi";
import { dominoes } from "../src/games/dominoes";
import { ur } from "../src/games/ur";
import { hex } from "../src/games/hex";
import { tafl } from "../src/games/tafl";
import { yacht } from "../src/games/yacht";
import { liars } from "../src/games/liars";
import { eights } from "../src/games/eights";
import { xiangqi } from "../src/games/xiangqi";
import { foxgeese } from "../src/games/foxgeese";
import { chess } from "../src/games/chess";
import { shogi } from "../src/games/shogi";
import { spades } from "../src/games/spades";
import { gin } from "../src/games/gin";
import type { RuleText } from "../../src/core/game";
import type { StrategyGuide } from "../../src/core/guide";
import { ALL_PAGES, ANALYTICS, GAMES, SITE_NAME, SITE_URL, VERIFY, imageUrl, pageUrl, type PageSeo } from "./pages";

/** What the static page text needs from a game adapter. */
interface GameText {
  title: string;
  presets: Array<{ name: string; description: string; options: unknown }>;
  rules(o: unknown): RuleText[];
  guide?: StrategyGuide;
}

const ADAPTERS: Record<string, GameText> = Object.fromEntries(
  [checkers, backgammon, morris, ludo, reversi, fourrow, mancala, dots, gomoku, go, halma, hearts, dominoes, ur, hex, tafl, yacht, liars, eights, xiangqi, foxgeese, chess, shogi, spades, gin].map((a) => [
    a.id,
    a as unknown as GameText,
  ]),
);

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** JSON for a <script> block: no "</script>" can end it early. */
const jsonLd = (o: unknown) => JSON.stringify(o, null, 2).replace(/</g, "\\u003c");

function headTags(p: PageSeo): string {
  const url = pageUrl(p.id);
  const img = imageUrl(p.id);
  const alt = p.game ? `Two bots playing ${p.game} on OnBoard` : "OnBoard's shelf of board games";
  const tags = [
    `<link rel="canonical" href="${url}" />`,
    `<link rel="icon" href="./favicon.svg" type="image/svg+xml" />`,
    `<meta name="theme-color" content="#0f2a22" />`,
    `<meta name="robots" content="index, follow, max-image-preview:large" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${SITE_NAME}" />`,
    `<meta property="og:title" content="${esc(p.title)}" />`,
    `<meta property="og:description" content="${esc(p.description)}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${img}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="${esc(alt)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${esc(p.title)}" />`,
    `<meta name="twitter:description" content="${esc(p.description)}" />`,
    `<meta name="twitter:image" content="${img}" />`,
  ];
  if (VERIFY.google) tags.push(`<meta name="google-site-verification" content="${esc(VERIFY.google)}" />`);
  if (VERIFY.bing) tags.push(`<meta name="msvalidate.01" content="${esc(VERIFY.bing)}" />`);
  const gc = ANALYTICS.goatcounter;
  if (gc) {
    if (!/^[a-z0-9-]+$/.test(gc)) throw new Error(`seo: GoatCounter code "${gc}" should be letters, digits and dashes`);
    // Cookieless page and event counts. Events go through site/src/analytics.ts.
    tags.push(`<script data-goatcounter="https://${gc}.goatcounter.com/count" async src="https://gc.zgo.at/count.js"></script>`);
  }
  tags.push(`<script type="application/ld+json">\n${jsonLd(structuredData(p))}\n</script>`);
  // Game pages carry a plain-text copy of the rules and guide for readers and
  // crawlers without JavaScript. The viewer replaces it as soon as it runs.
  if (p.game) {
    tags.push(`<script>document.documentElement.classList.add("js")</script>`);
    tags.push(`<style>.js .prerender { display: none; }</style>`);
  }
  return tags.map((t) => `    ${t}`).join("\n");
}

function structuredData(p: PageSeo): unknown {
  const site = { "@type": "WebSite", "@id": `${SITE_URL}#site`, name: SITE_NAME, url: SITE_URL, inLanguage: "en" };
  if (!p.game) {
    return {
      "@context": "https://schema.org",
      "@graph": [
        { ...site, description: p.description },
        {
          "@type": "ItemList",
          name: "Games on OnBoard",
          itemListElement: GAMES.map((g, i) => ({ "@type": "ListItem", position: i + 1, name: g.game, url: pageUrl(g.id) })),
        },
      ],
    };
  }
  return {
    "@context": "https://schema.org",
    "@graph": [
      site,
      {
        "@type": ["WebPage", "LearningResource"],
        "@id": `${pageUrl(p.id)}#page`,
        name: p.title,
        description: p.description,
        url: pageUrl(p.id),
        image: imageUrl(p.id),
        inLanguage: "en",
        isPartOf: { "@id": `${SITE_URL}#site` },
        isAccessibleForFree: true,
        learningResourceType: "Interactive replay with explanations",
        educationalLevel: "Beginner",
        teaches: [`${p.game} rules`, `${p.game} strategy`],
        about: { "@type": "Game", name: p.game, ...(p.alsoKnownAs ? { alternateName: p.alsoKnownAs } : {}) },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Game library", item: SITE_URL },
          { "@type": "ListItem", position: 2, name: p.game, item: pageUrl(p.id) },
        ],
      },
    ],
  };
}

/** The rules and strategy guide as plain HTML, the same text the viewer's drawer shows. */
function prerender(p: PageSeo): string {
  const a = ADAPTERS[p.id];
  if (!a) throw new Error(`seo: no game adapter for page "${p.id}"`);
  const preset = a.presets[0];
  const rules = a.rules(preset.options);
  const g = a.guide;
  const others = GAMES.filter((o) => o.id !== p.id);
  const out: string[] = [];
  out.push(`<main class="prerender">`);
  out.push(`<p><a href="./index.html">OnBoard</a> › ${esc(p.game)}</p>`);
  out.push(`<h1>How to play ${esc(p.game)}</h1>`);
  out.push(`<p>${esc(p.description)}</p>`);
  out.push(`<p><strong>Turn on JavaScript to watch the bots play a full game, one explained move at a time, and to pick other moves at key moments and see where they lead.</strong></p>`);
  out.push(`<section><h2>${esc(p.game)} rules: ${esc(preset.name)}</h2>`);
  out.push(`<p>${esc(preset.description)}</p>`);
  for (const r of rules) out.push(`<h3>${esc(r.title)}</h3><p>${esc(r.summary)}</p>`);
  if (a.presets.length > 1) {
    out.push(`<h3>Other rule sets on OnBoard</h3><ul>`);
    for (const o of a.presets.slice(1)) out.push(`<li><strong>${esc(o.name)}.</strong> ${esc(o.description)}</li>`);
    out.push(`</ul>`);
  }
  out.push(`</section>`);
  if (g) {
    out.push(`<section><h2>${esc(p.game)} strategy for beginners</h2><p>${esc(g.intro)}</p>`);
    for (const s of g.sections) {
      out.push(`<h3>${esc(s.title)}</h3><p>${esc(s.lead)}</p><ul>`);
      for (const pt of s.points) out.push(`<li>${esc(pt)}</li>`);
      out.push(`</ul>`);
    }
    out.push(`<h3>Sources</h3><ul>`);
    for (const s of g.sources) {
      const t = s.url ? `<a href="${esc(s.url)}" rel="nofollow">${esc(s.title)}</a>` : esc(s.title);
      out.push(`<li>${t}, ${esc(s.by)}. ${esc(s.note)}</li>`);
    }
    out.push(`</ul></section>`);
  }
  out.push(`<nav aria-label="More games"><h2>More games to learn</h2><ul>`);
  for (const o of others) out.push(`<li><a href="./${o.id}.html">How to play ${esc(o.game)}</a></li>`);
  out.push(`</ul></nav>`);
  out.push(`<footer><p>${esc(COPYRIGHT)}</p></footer>`);
  out.push(`</main>`);
  return out.join("\n");
}

function sitemap(today: string): string {
  const rows = ALL_PAGES.map(
    (p) =>
      `  <url>\n    <loc>${pageUrl(p.id)}</loc>\n    <lastmod>${today}</lastmod>\n    <priority>${p.id === "index" ? "1.0" : "0.8"}</priority>\n  </url>`,
  );
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.join("\n")}\n</urlset>\n`;
}

function robots(): string {
  // Crawlers read robots.txt only at a host's root, which is where the site
  // is served (gamesonboard.github.io/).
  return `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}sitemap.xml\n`;
}

/** Adds search and social metadata to every page and writes sitemap.xml and robots.txt. */
export function seo(): Plugin {
  const byId = new Map(ALL_PAGES.map((p) => [p.id, p]));
  return {
    name: "onboard-seo",
    transformIndexHtml(html, ctx) {
      const id = basename(ctx.filename, ".html");
      const p = byId.get(id);
      if (!p) throw new Error(`seo: no metadata for page "${id}" (add it to site/seo/pages.ts)`);
      let out = html
        .replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(p.title)}</title>`)
        .replace(/<meta name="description"[^>]*>/, `<meta name="description" content="${esc(p.description)}" />`)
        .replace(/\s*<\/head>/, `\n${headTags(p)}\n  </head>`);
      if (p.game) out = out.replace("<body>", `<body>\n${prerender(p)}`);
      return out;
    },
    generateBundle() {
      const today = new Date().toISOString().slice(0, 10);
      this.emitFile({ type: "asset", fileName: "sitemap.xml", source: sitemap(today) });
      this.emitFile({ type: "asset", fileName: "robots.txt", source: robots() });
    },
  };
}


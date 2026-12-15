/**
 * Adds an approved player tip to src/community/tips.json.
 *
 *   npx tsx scripts/add-tip.ts <event.json>     # GitHub Actions: $GITHUB_EVENT_PATH
 *   npx tsx scripts/add-tip.ts --issue 42       # by hand: reads the public issue
 *
 * Writes a short Markdown report to $TIP_RESULT (if set) for the workflow to
 * post on the issue, and exits 1 when the tip can't be published as written.
 */
import { readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { GAMES } from "../site/seo/pages";
import { tipFromIssue, upsertTip, TIPS_REPO, type PlayerTip, type TipIssue } from "../src/core/tips";

const TIPS = fileURLToPath(new URL("../src/community/tips.json", import.meta.url));

async function readIssue(args: string[]): Promise<TipIssue> {
  if (args[0] === "--issue") {
    const n = Number(args[1]);
    const res = await fetch(`https://api.github.com/repos/${TIPS_REPO}/issues/${n}`, {
      headers: { accept: "application/vnd.github+json" },
    });
    if (!res.ok) throw new Error(`Couldn't read issue ${n}: HTTP ${res.status}`);
    const j = (await res.json()) as { number: number; body: string | null };
    return { number: j.number, body: j.body ?? "" };
  }
  const event = JSON.parse(readFileSync(args[0], "utf8")) as { issue: { number: number; body: string | null } };
  return { number: event.issue.number, body: event.issue.body ?? "" };
}

function report(md: string) {
  console.log(md);
  if (process.env.TIP_RESULT) appendFileSync(process.env.TIP_RESULT, md + "\n");
}

const issue = await readIssue(process.argv.slice(2));
const games = Object.fromEntries(GAMES.map((g) => [g.id, g.game]));
const today = new Date().toISOString().slice(0, 10);
const res = tipFromIssue(issue, games, today);

if ("errors" in res) {
  report(
    "This tip couldn't go on the site as written:\n\n" +
      res.errors.map((e) => `- ${e}`).join("\n") +
      "\n\nEdit the issue to fix it, then remove and add the `approved-tip` label again.",
  );
  process.exit(1);
}

const tips = JSON.parse(readFileSync(TIPS, "utf8")) as PlayerTip[];
writeFileSync(TIPS, JSON.stringify(upsertTip(tips, res.tip), null, 2) + "\n");
const page = `https://gamesonboard.github.io/${res.tip.game}.html`;
report(`Thanks! This tip is now on the ${games[res.tip.game]} Strategy tab: ${page} (it can take a few minutes to appear).`);

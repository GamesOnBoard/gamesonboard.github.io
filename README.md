# OnBoard

Learn a board game by watching bots play it, one explained move at a time. Then go play real people.

OnBoard is a learn-only website. Bots play complete games offline, every move gets a plain-language explanation built from the rules engine's facts, and the site serves those replays as static files. There is no playing against bots, no accounts and no server, so it costs nothing to run.

The first game is **Checkers**, with three rule presets:

| Preset | Board | Key rules |
| --- | --- | --- |
| English draughts (default) | 8x8 | Captures mandatory, men capture forward only, kings move one square |
| International draughts | 10x10 | Flying kings, men capture backward, must take the longest capture, Light moves first |
| Casual | 8x8 | English rules, but captures are optional |

Single rule switches can also be flipped in the viewer's Advanced panel; that game is then simulated in the visitor's browser.

## How it works

1. **Rules engine** (`src/games/checkers/engine.ts`) decides what is legal. Each game implements the small shared interface in `src/core/game.ts`.
2. **Bots** (`src/bots/mcts.ts`) pick moves with Monte Carlo tree search. Skill comes from the search budget (beginner, club, expert). Search also records each candidate move's estimated win rate.
3. **Fact packets and explanations** (`src/games/checkers/explain.ts`): code gathers the facts about each move (rules used, forced captures, candidates and win rates, threats, key moments), and sentence templates turn them into three layers: *what happened*, *why it is allowed*, and *why it matters* at key moments. A guardrail rejects any text naming a square or number that is not in the facts. No AI model is used in version 1.
4. **Rule text** (`src/games/checkers/rules-text.ts`) is our own paraphrase, keyed by rule id, so official wording can replace it later.
5. **Simulation** (`scripts/simulate.ts`) plays bot-vs-bot games and writes replay bundles to `site/public/replays/checkers/`.
6. **Viewer** (`site/`) is a static page that steps through replays.

## Commands

```sh
npm install
npm test                 # rules, bot and explanation tests
npm run dev              # viewer at http://localhost:5173
npm run simulate         # regenerate the sample replays (a few minutes)
npm run simulate -- --preset english --games 20 --matchups expert-expert,expert-club
npm run build            # static site in dist/
```

Long simulation batches are meant to run on your own computer, ideally overnight and plugged in.

## Hosting

`dist/` is a plain static site. The included GitHub Actions workflow deploys it to GitHub Pages on every push to `main` once Pages is set to "GitHub Actions" in the repository settings. Cloudflare Pages works too: build command `npm run build`, output folder `dist`.

## Guesses to tune

Bot budgets, the material weights in the bot's position estimate, the 15-point key-moment threshold and the draw rule for quiet moves are first guesses.

## Licensing

All rights reserved for now; no open-source license is granted. Dependencies are dev tools under permissive licenses (MIT), and nothing in the product depends on BoardGameGeek data.

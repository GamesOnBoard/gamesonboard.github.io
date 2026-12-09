# OnBoard

Learn a board game by watching bots play it, one explained move at a time. At any key moment, pick a different move and the same bots play it out, so you can see where each choice leads. Then go play real people.

Live at https://gamesonboard.github.io/

OnBoard is a learn-only website. Bots play complete games offline, every move gets a plain-language explanation built from the rules engine's facts, and the site serves those replays as static files. There is no playing against bots, no accounts and no server, so it costs nothing to run.

The home page is a game library: box covers on a shelf. Each box opens that game's viewer.

| Game | Presets | What it teaches |
| --- | --- | --- |
| **Checkers** | English (default), International, Casual | Jumps, forced captures, crowning kings |
| **Backgammon** | Standard without the doubling cube (default), Short game (3 checkers each), Casual (free dice) | Dice, hitting, the bar, making points, primes, bearing off, pip counts and the exact odds of being hit |
| **Nine Men's Morris** | Nine men's (default), Twelve men's (diagonals), No flying | Placing, sliding and flying, mills, threats and blocks |
| **Ludo** (game night) | Classic 4 players (default), Two players, Blocks | Getting out on a 6, captures, safe squares, blocks, racing home |
| **Reversi** | Standard 8x8 (default), 6x6, Empty centre | Flipping, corners, edges, mobility and quiet moves |
| **Four in a Row** | Standard 7x6 (default), 9x7 grid, Pull from the bottom | Threats, blocks, stacked threats, the centre columns |
| **Mancala** | Kalah (default), Oware, Quick Kalah (3 seeds) | Sowing, extra turns, captures, feeding (Oware) |
| **Dots and Boxes** | 3x3 boxes (default), 5x5 boxes, Border drawn | Claiming boxes, safe lines, giving away chains |
| **Gomoku** | Freestyle 15x15 (default), Exactly five, 19x19 | Fours, open threes, blocks, double threats |
| **Go** | 9x9 area scoring (default), 7x7, Territory scoring | Liberties, capture, atari, ko, counting |
| **Chinese Checkers** (two players) | 10 pegs (default), 6 pegs, Long hops | Steps, hop chains, ladders, stragglers |
| **Hearts** (four players, open hands) | Short match to 50 (default), Classic to 100, Jack of diamonds | Following suit, ducking, dumping the Q♠, passing, shooting the moon |
| **Dominoes** (two players, open hands) | Block to 50 (default), Draw to 50, Block to 100 counting both hands | Matching ends, doubles, shedding pips, locking the opponent out, blocked hands |
| **Royal Game of Ur** | Common modern rules (default), 5 pieces, No safe square | Dice odds, rosettes and extra rolls, the safe middle rosette, captures in the shared lane |
| **Hex** | 11x11 with swap rule (default), 9x9, No swap | Bridges, blocking at a distance, edge connection, the swap rule |
| **Tafl** | Brandubh 7x7 (default), Tablut 9x9 (edge escape), Strong king | Sandwich captures, guarding corners, escape threats, surrounding the king |
| **Yacht** (two players) | Classic sheet (default), With number bonus, Extended sheet | Which dice to keep, the odds of each box, when to take a zero |
| **Liar's Dice** (two players) | Ones wild (default), No wild ones, Spot on with 3 dice | Counting hidden dice, the odds of a bid, bluffing, when to call |
| **Crazy Eights** (two players, open hands) | To 100 (default), Draw one card, Short match to 50 | Matching suit or rank, saving eights, choosing a suit, shedding high cards |
| **Xiangqi** (Chinese chess) | Standard (default), No cannons, Stalemate draws | Piece moves, the river and palace, cannon screens, checks, forks, checkmate |
| **Fox and Geese** | 13 geese with diagonals (default), 17 geese, Straight lines only | Building a wall, unbacked geese, jump chains, trapping the fox |
| **Chess** | Standard (default), Kings and pawns, No castling | How each piece moves, castling, en passant, promotion, forks, checkmate and the draw rules |
| **Shogi** (Japanese chess) | Standard (default), Rook handicap, Two-piece handicap | Piece moves, drops, promotion, castles, attacking the king |
| **Spades** (four players in partnerships, open hands) | To 250 (default), To 500, Simple scoring | Bidding tricks, spades as trump, nil bids, bags, partnership play |
| **Gin Rummy** (two players, open hands) | Short match to 50 (default), Full match to 100, Gin only | Sets and runs, deadwood, stock or discard, knocking, gin and undercuts |

Single rule switches can be flipped in each viewer's rules drawer; that game is then simulated in the visitor's browser.

## How it works

Every game is a package in `src/games/<game>/` with the same parts: `engine.ts`, `options.ts` (presets and switches), `rules-text.ts`, `explain.ts` and `simulate.ts`.

1. **Rules engine** decides what is legal. Each game implements the small shared interface in `src/core/game.ts`; dice games add the chance steps (`ChanceEngine`).
2. **Bots**: Checkers, Morris, Reversi, Four in a Row, Mancala, Dots and Boxes, Gomoku, Go and Chinese Checkers use Monte Carlo tree search (`src/bots/mcts.ts`); skill comes from the search budget. Games where random playouts mislead (Four in a Row, Dots and Boxes, Gomoku, Go, Chinese Checkers) give the search a simple playout rule through the engine's optional `playoutMove`, and games with many legal moves (Gomoku, Go, Chinese Checkers) give it a shortlist through `searchMoves`. Hearts bots (`src/games/hearts/bot.ts`) deal the unseen cards at random many times, play each hand out with simple rules, and pick the card that takes the fewest points on average. Ludo's bots judge each play by progress and safety and look one roll ahead (`src/games/ludo/bot.ts`); Royal Game of Ur bots work the same way over its five possible rolls (`src/games/ur/bot.ts`). Dominoes bots deal the unseen tiles many times, as Hearts does (`src/games/dominoes/bot.ts`). Hex bots run the tree search with a two-distance estimate of how close each side is to connecting instead of random playouts. Tafl, Xiangqi, Fox and Geese, Chess and Shogi bots use a small alpha-beta search (`src/bots/alphabeta.ts`) because one reply can decide the game. Yacht bots work out the exact dice odds of every keep and score choice (`src/games/yacht/bot.ts`). Liar's Dice bots weigh each bid by the binomial odds over the hidden dice (`src/games/liars/bot.ts`). Crazy Eights bots deal the unseen cards many times, as Hearts does (`src/games/eights/bot.ts`); so do Spades bots, which also bid by counting likely tricks (`src/games/spades/bot.ts`). Gin Rummy bots throw the card that leaves the least deadwood; the expert also keeps cards that could still grow into melds and avoids feeding the cards the opponent picks up (`src/games/gin/bot.ts`). Backgammon uses a lookahead bot (`src/bots/lookahead.ts`) that scores each play, then averages over all 21 possible replies of the dice and the opponent's best answer. Both record each candidate move's estimated win rate.
3. **Fact packets and explanations** (`src/games/<game>/explain.ts`, shared parts in `src/core/packet.ts`): code gathers the facts about each move (rules used, forced captures, candidates and win rates, threats, key moments), and sentence templates turn them into three layers: *what happened*, *why it is allowed*, and *why it matters* at key moments. A guardrail rejects any text naming a square or number that is not in the facts.
   - **Live AI coach (switched off)**: on a real laptop (2026-12-09), Qwen3 1.7B ran at about 1.5 s per move, but it mostly repeated the template text and got about 1 line in 10 subtly wrong, so no game page turns it on. Richer facts come first. How it works: an opt-in button on the commentary card runs a small language model (Qwen3 1.7B, Apache-2.0) in the visitor's own browser with [WebLLM](https://github.com/mlc-ai/web-llm) and WebGPU. Nothing downloads until the visitor opts in (about 1 GB once, then cached by the browser). The model sees only the move's facts (`src/games/checkers/ai.ts`, prompt in `src/core/ai.ts`) and rewrites them as a coach would; its text replaces the template sentence only if it passes the game's guardrail (no squares, numbers, kings, captures or threats that the facts do not have). Otherwise, or without WebGPU, the template text stays. The model runs in a worker (`site/src/ai/`) and writes the next two moves ahead so Play does not wait. To add another game, give its adapter an `ai` field with `facts` and `check`.
4. **Rule text** (`rules-text.ts`) is our own paraphrase, keyed by rule id, so official wording can replace it later.
5. **Simulation** (`scripts/simulate.ts`) plays bot-vs-bot games and writes replay bundles to `site/public/replays/<game>/`.
   - **What-if lines**: every game's `simulateGame` runs on the shared turn loop in `src/core/runner.ts`. Given a recorded game, a move index and one of the moves its bot considered there, it replays the recorded moves (same deal and dice), plays the visitor's pick, and lets the same bots play on to the end. The game page's worker (`site/src/workers/what-if.ts`) streams each move to the viewer as it is ready. A pick always plays out the same way, so links like `#preset=english&game=2&move=30&try=22:d2-e3` show the same line.
6. **Site** (`site/`): `index.html` is the library; each game page (`checkers.html`, `backgammon.html`, `morris.html`, `ludo.html`, `reversi.html`, `fourrow.html`, `mancala.html`, `dots.html`, `gomoku.html`, `go.html`, `halma.html`, `hearts.html`, `dominoes.html`, `ur.html`, `hex.html`, `tafl.html`, `yacht.html`, `liars.html`, `eights.html`, `xiangqi.html`, `foxgeese.html`, `chess.html`, `shogi.html`, `spades.html`, `gin.html`) runs the shared viewer (`site/src/viewer/`) with a small per-game adapter (`site/src/games/`) that draws the board.

## Commands

```sh
npm install
npm test                 # rules, bot and explanation tests
npm run dev              # viewer at http://localhost:5173
npm run simulate         # regenerate the sample replays for every game (a few minutes)
npm run simulate -- --game backgammon --games 4
npm run simulate -- --game checkers --preset english --games 20 --matchups expert-expert,expert-club
npm run retext           # re-render explanation text from stored facts
npm run build            # static site in dist/
```

Long simulation batches are meant to run on your own computer, ideally overnight and plugged in.

## Hosting

`dist/` is a plain static site. The included GitHub Actions workflow deploys it to GitHub Pages on every push to `main` once Pages is set to "GitHub Actions" in the repository settings. Cloudflare Pages works too: build command `npm run build`, output folder `dist`.

## Search and sharing

`site/seo/pages.ts` holds each page's title, description and other names, and `site/seo/plugin.ts` turns it into tags at build time: canonical link, Open Graph and Twitter preview tags, JSON-LD structured data (WebSite, game list, LearningResource and breadcrumbs), `sitemap.xml` and `robots.txt`. Each game page also carries a plain-HTML copy of its rules and strategy guide for readers and crawlers without JavaScript; the viewer replaces it when it starts.

- Preview images live in `site/public/og/`. After a board's look or a sample replay changes: `npm run build && npm run og-images` (needs Playwright installed globally).
- Search engine ownership: set `GOOGLE_SITE_VERIFICATION` or `BING_SITE_VERIFICATION` (the meta tag's content value) in `site/seo/pages.ts` or as build env variables.
- The site is served from the domain root (`gamesonboard.github.io`, from the `GamesOnBoard/gamesonboard.github.io` repository), so `robots.txt` counts and points crawlers to the sitemap. Set `SITE_URL` when moving to a custom domain.

## Guesses to tune

Bot budgets, the weights in each game's position estimate, the 15-point key-moment threshold, the draw rules for quiet moves (Checkers, Morris) the twelve men's morris "full board is a draw" rule, the length limits for Oware and pull-from-the-bottom Four in a Row, the position estimates for the newer games, Hearts and Dominoes win chances (rough projections from the scores), the Ur and Tafl position estimates, and the 200-move Tafl length limit are first guesses. Go games are played out until dead stones are captured, so every stone left at the end counts as alive. Backgammon win chances are rough estimates from a hand-written evaluation, not a trained network.

## Licensing

© 2026 GamesOnBoard. All rights reserved; see [LICENSE](LICENSE). No open-source license is granted. Dependencies are dev tools under permissive licenses (MIT), plus WebLLM (Apache-2.0) for the opt-in AI coach, whose model (Qwen3 1.7B) is also Apache-2.0. Nothing in the product depends on BoardGameGeek data.

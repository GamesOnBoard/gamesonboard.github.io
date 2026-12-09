/**
 * Search and social metadata for every page, in one place.
 *
 * The build (site/seo/plugin.ts) turns this into <title>, meta description,
 * canonical link, Open Graph and Twitter tags, JSON-LD, sitemap.xml and
 * robots.txt. Titles stay under about 60 characters and descriptions under
 * about 155, so search results show them whole.
 */

/**
 * Public address of the site, with a trailing slash. Absolute URLs are needed
 * for canonical links, social previews and the sitemap. Set SITE_URL at build
 * time to move to another host or a custom domain.
 */
export const SITE_URL = withSlash(process.env.SITE_URL || "https://gamesonboard.github.io/");

/**
 * Search engine ownership tokens. Paste the content value of the meta tag that
 * Google Search Console or Bing Webmaster Tools gives you (or set the env
 * variables at build time). Empty means no tag is written.
 */
export const VERIFY = {
  google: process.env.GOOGLE_SITE_VERIFICATION || "",
  bing: process.env.BING_SITE_VERIFICATION || "",
};

/**
 * GoatCounter site code: the "code" part of https://<code>.goatcounter.com.
 * Visitor counting is cookieless and needs no consent banner. count.js skips
 * localhost by itself. Build with GOATCOUNTER_CODE="" to leave the script out
 * (forks, test builds), or another code to count elsewhere.
 */
export const ANALYTICS = {
  goatcounter: process.env.GOATCOUNTER_CODE ?? "gamesonboard",
};

export const SITE_NAME = "OnBoard";

export interface PageSeo {
  /** File name without .html; "index" is the library. */
  id: string;
  /** Game name as players know it. Empty for the library. */
  game: string;
  title: string;
  description: string;
  /** Other names people search for. */
  alsoKnownAs?: string[];
}

export const LIBRARY: PageSeo = {
  id: "index",
  game: "",
  title: "OnBoard: Learn Board Games by Watching Bots Play",
  description:
    "Learn the rules and strategy of 25 classic board games by watching bots play full games, with every move explained in plain language. Free, no sign-up.",
};

export const GAMES: PageSeo[] = [
  {
    id: "checkers",
    game: "Checkers",
    title: "How to Play Checkers: Rules and Strategy | OnBoard",
    description:
      "Learn checkers by watching two bots play, with every jump, king and forced capture explained. English and international draughts rules, plus strategy tips.",
    alsoKnownAs: ["Draughts", "International draughts"],
  },
  {
    id: "backgammon",
    game: "Backgammon",
    title: "How to Play Backgammon: Rules and Strategy | OnBoard",
    description:
      "Learn backgammon by watching bots play. Every roll and move explained: hitting, the bar, making points, primes, bearing off and the odds of being hit.",
  },
  {
    id: "morris",
    game: "Nine Men's Morris",
    title: "How to Play Nine Men's Morris: Rules and Strategy | OnBoard",
    description:
      "Learn Nine Men's Morris by watching bots play a full game. Placing, sliding, flying and mills explained move by move, plus Twelve Men's Morris rules.",
    alsoKnownAs: ["Mill", "Merels", "Mills"],
  },
  {
    id: "ludo",
    game: "Ludo",
    title: "How to Play Ludo: Rules and Strategy | OnBoard",
    description:
      "Learn Ludo by watching four bots play. Rolling a six to get out, captures, safe squares, blocks and the race home, all explained in plain language.",
  },
  {
    id: "reversi",
    game: "Reversi",
    title: "How to Play Reversi: Rules and Strategy | OnBoard",
    description:
      "Learn Reversi by watching bots play, with every flip explained. Why corners and edges matter, mobility, quiet moves, and 8x8 and 6x6 boards.",
  },
  {
    id: "fourrow",
    game: "Four in a Row",
    title: "How to Play Four in a Row: Rules and Strategy | OnBoard",
    description:
      "Learn Four in a Row by watching bots drop discs and set traps. Threats, blocks, stacked threats and why the centre column matters, move by move.",
  },
  {
    id: "mancala",
    game: "Mancala",
    title: "How to Play Mancala (Kalah and Oware) | OnBoard",
    description:
      "Learn Mancala by watching bots play Kalah and Oware. Sowing, extra turns, captures and feeding rules explained for every move, plus strategy tips.",
    alsoKnownAs: ["Kalah", "Oware", "Awari"],
  },
  {
    id: "dots",
    game: "Dots and Boxes",
    title: "How to Play Dots and Boxes: Rules and Strategy | OnBoard",
    description:
      "Learn Dots and Boxes by watching bots play. Safe lines, claiming boxes, chains and the double-cross trick that wins the endgame, explained move by move.",
  },
  {
    id: "gomoku",
    game: "Gomoku",
    title: "How to Play Gomoku: Rules and Strategy | OnBoard",
    description:
      "Learn Gomoku (five in a row) by watching bots play. Open threes, fours, blocks and double threats explained move by move on 15x15 and 19x19 boards.",
    alsoKnownAs: ["Five in a Row"],
  },
  {
    id: "go",
    game: "Go",
    title: "How to Play Go (9x9): Rules and Strategy | OnBoard",
    description:
      "Learn Go on a 9x9 board by watching bots play. Liberties, capture, atari, ko and counting the score, all explained in plain language for beginners.",
    alsoKnownAs: ["Baduk", "Weiqi"],
  },
  {
    id: "halma",
    game: "Chinese Checkers",
    title: "How to Play Chinese Checkers: Rules and Strategy | OnBoard",
    description:
      "Learn Chinese Checkers by watching two bots race across the star. Steps, hop chains, ladders and stragglers explained move by move.",
    alsoKnownAs: ["Sternhalma"],
  },
  {
    id: "hearts",
    game: "Hearts",
    title: "How to Play Hearts (Card Game): Rules and Strategy | OnBoard",
    description:
      "Learn the card game Hearts by watching four bots play with open hands. Following suit, passing, ducking, the queen of spades and shooting the moon.",
  },
  {
    id: "dominoes",
    game: "Dominoes",
    title: "How to Play Dominoes: Rules and Strategy | OnBoard",
    description:
      "Learn dominoes by watching two bots play the block and draw games with open hands. Matching ends, doubles, shedding pips, blocked hands and scoring.",
    alsoKnownAs: ["Block dominoes", "Draw dominoes"],
  },
  {
    id: "ur",
    game: "Royal Game of Ur",
    title: "How to Play the Royal Game of Ur: Rules and Strategy | OnBoard",
    description:
      "Learn the Royal Game of Ur, one of the oldest board games known, by watching two bots race. Dice odds, rosettes, extra rolls and captures explained.",
    alsoKnownAs: ["Game of Twenty Squares", "Ur"],
  },
  {
    id: "hex",
    game: "Hex",
    title: "How to Play Hex: Rules and Strategy | OnBoard",
    description:
      "Learn the connection game Hex by watching two bots play on 11x11 and 9x9 boards. Bridges, blocking at a distance, edge templates and the swap rule.",
    alsoKnownAs: ["Con-tac-tix", "Polygon"],
  },
  {
    id: "tafl",
    game: "Tafl",
    title: "How to Play Tafl (Hnefatafl): Rules and Strategy | OnBoard",
    description:
      "Learn the Viking siege game Tafl by watching bots play Brandubh and Tablut. Sandwich captures, guarding corners, escape threats and trapping the king.",
    alsoKnownAs: ["Hnefatafl", "Brandubh", "Tablut", "Viking chess"],
  },
  {
    id: "yacht",
    game: "Yacht",
    title: "How to Play Yacht (Dice Game): Rules and Strategy | OnBoard",
    description:
      "Learn the dice game Yacht by watching two bots play, with the odds behind every keep and every box choice explained. Classic and extended score sheets.",
    alsoKnownAs: ["Yacht dice", "Generala", "Poker dice"],
  },
  {
    id: "liars",
    game: "Liar's Dice",
    title: "How to Play Liar's Dice: Rules and Strategy | OnBoard",
    description:
      "Learn Liar's Dice by watching two bots bid and bluff, with the odds of every bid shown. Wild ones, calling liar, spot on and when to raise or call.",
    alsoKnownAs: ["Perudo", "Dudo", "Bluff dice"],
  },
  {
    id: "eights",
    game: "Crazy Eights",
    title: "How to Play Crazy Eights: Rules and Strategy | OnBoard",
    description:
      "Learn the card game Crazy Eights by watching two bots play with open hands. Matching suit or rank, saving eights, choosing a suit and shedding cards.",
    alsoKnownAs: ["Eights", "Switch", "Swedish rummy"],
  },
  {
    id: "xiangqi",
    game: "Xiangqi",
    title: "How to Play Xiangqi (Chinese Chess): Rules and Strategy | OnBoard",
    description:
      "Learn Xiangqi, Chinese chess, by watching two bots play. How every piece moves, the river and palace, cannon screens, checks, forks and checkmate.",
    alsoKnownAs: ["Chinese chess", "Elephant chess"],
  },
  {
    id: "foxgeese",
    game: "Fox and Geese",
    title: "How to Play Fox and Geese: Rules and Strategy | OnBoard",
    description:
      "Learn the old hunt game Fox and Geese by watching two bots play. How the geese build a wall to trap the fox, and how the fox jumps its way free.",
    alsoKnownAs: ["Fox and hounds", "Asalto"],
  },
  {
    id: "chess",
    game: "Chess",
    title: "How to Play Chess: Rules and Strategy for Beginners | OnBoard",
    description:
      "Learn chess by watching two bots play, with every move explained. How each piece moves, castling, en passant, checkmate, forks and opening principles.",
    alsoKnownAs: ["Western chess", "International chess"],
  },
  {
    id: "shogi",
    game: "Shogi",
    title: "How to Play Shogi (Japanese Chess): Rules and Strategy | OnBoard",
    description:
      "Learn Shogi, Japanese chess, by watching two bots play. How each piece moves, drops, promotion, castles and checkmate, with every move explained.",
    alsoKnownAs: ["Japanese chess", "Shōgi"],
  },
  {
    id: "spades",
    game: "Spades",
    title: "How to Play Spades: Rules, Bidding and Strategy | OnBoard",
    description:
      "Learn Spades by watching four bots play in partnerships. How bidding works, why spades are trump, nil bids, bags and scoring, with every move explained.",
    alsoKnownAs: ["Partnership Spades", "Spades card game"],
  },
  {
    id: "gin",
    game: "Gin Rummy",
    title: "How to Play Gin Rummy: Rules and Strategy | OnBoard",
    description:
      "Learn Gin Rummy by watching two bots play. Sets and runs, deadwood, when to knock, going gin and undercuts, with every draw and discard explained.",
    alsoKnownAs: ["Gin", "Knock rummy"],
  },
];

export const ALL_PAGES: PageSeo[] = [LIBRARY, ...GAMES];

export function pageUrl(id: string): string {
  return id === "index" ? SITE_URL : `${SITE_URL}${id}.html`;
}

export function imageUrl(id: string): string {
  return `${SITE_URL}og/${id}.jpg`;
}

function withSlash(u: string): string {
  return u.endsWith("/") ? u : `${u}/`;
}

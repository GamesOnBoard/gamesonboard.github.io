/**
 * "How the bots play" for each game page: how the bots choose moves, what
 * their percentages mean, and how strong they are. Shown in the Rules drawer
 * and behind the "How?" link by the win-chance meter. Keep these honest:
 * players of these games will check them.
 */
const SEARCH = (what: string, strength: string) =>
  `The bots look several moves ahead for both sides (alpha-beta search), following every capture to the end (where the game has captures) so they don't stop counting halfway through an exchange. They score the positions they reach by ${what}. The percentage turns that score into a rough chance to win: it is the bot's opinion, not a measured probability. ${strength}`;

const CARDS = (what: string) =>
  `The bots can't see other players' cards. For each choice they deal the unseen cards at random many times (keeping to what the play so far has revealed), ${what}, and pick the choice that does best on average. The percentages are those averages.`;

export const BOT_NOTES: Record<string, string> = {
  go: "Every move was played by KataGo, a strong open-source Go program (MIT licence) that uses a neural network trained on millions of games. Under each move you see its estimate of the final score, komi included, and each side's chance to win. Its occasional variety in the first few moves is on purpose: it picks among moves it rates nearly equal, so the games differ.",
  backgammon:
    "The bots use a small neural network that we trained ourselves by self-play, the method of the classic TD-Gammon program. It rates every position by its chance to win. The Club and Expert bots also average over all 21 rolls the opponent could throw next. The percentage is the network's chance to win. It plays a solid intermediate game, well short of top programs, and there is no doubling cube.",
  chess: SEARCH(
    "material, pawn structure and piece placement",
    "The Expert bot is a reasonable club player, far below a modern chess engine: it can misjudge long-term plans and some endgames.",
  ),
  xiangqi: SEARCH("material and piece placement", "The Expert bot is a reasonable club player, far below a modern engine."),
  shogi: SEARCH("material (pieces in hand included) and king safety", "The Expert bot is a reasonable amateur, far below a modern engine."),
  checkers: SEARCH(
    "material, advancement of men, the back row and the centre, with trades favoured when ahead",
    "The Expert bot plays a sound tactical game but does not know opening books or endgame databases.",
  ),
  tafl: SEARCH("king mobility, open routes to the corners and material", "The Expert bot plays a fair game; Tafl strategy is less well studied than chess, so treat its plans as one sensible approach."),
  foxgeese: SEARCH("the fox's freedom, the geese's wall and captures", "With a deep search the bots play this small game well."),
  reversi: SEARCH("corners (and the risky squares next to empty corners), mobility and, near the end, disc count", "They know the main ideas but are well short of a strong Othello program."),
  fourrow: SEARCH("the open lines each side still has", "On a board this small the Expert bot plays close to perfectly, but not every move is the proven best."),
  gomoku: "Each move, the bots first read the threats the way strong players do: win at once, block a four, answer an open three, and search for a forced win by a chain of fours, or of fours and open threes, that the opponent must keep answering. They play such a win as soon as they find it, and they drop any move that would leave the opponent one. Otherwise they play thousands of quick practice games over the most promising points and pick the move that won most often. The percentage is that share of wins; 99% means a forced win was found. In our tests the new Expert bot beat our previous Expert bot in all 6 games, with both colours. Dedicated Gomoku engines are still much stronger, and in freestyle Black's first move is a large edge.",
  hex: "The bots use Monte Carlo tree search in the style of the strong research programs. From each position they fill the rest of the board at random tens of thousands of times (a full Hex board always has exactly one winner), and in those games a player whose bridge or edge template is cut into always answers by taking the other cell. A cell gets credit whenever its owner went on to win, so the search learns quickly which cells matter, and the cells on either side's shortest connection are looked at first. The Expert bot plays 120,000 such games per move. The percentage is its share of wins. Under the swap rule, Red's opening is judged by what it is still worth after Blue's best swap decision. In our tests the new Expert bot beat our previous Expert bot in every game, but it is still short of the top Hex programs, which also prove connections with exact solvers.",
  mancala: SEARCH("the seeds in each store and on each side", "The Expert bot looks many sowings ahead and plays a strong game."),
  morris: SEARCH("pieces, mill threats and mobility", "The Expert bot plays a sound game; the placing phase is where its choices are least certain."),
  dots: "Once the rest of the game is small enough to search completely (on the 5x5 board, the last 28 lines for the Expert bot and the last 20 for the Club bot), the bots solve it exactly, so their endgame is perfect: they know when to take every box and when to leave the last two boxes of a chain (a double-dealing move) to keep control. The percentage is then 100, 50 or 0: a won, drawn or lost game with best play. Before that, they play thousands of quick games to the end with the habits of strong players (draw safe lines while there are any, then open the smallest chain, keep control while long chains remain) and hand the last stretch of each to the solver. The percentage is then the share of those games won. In our tests the new Expert bot won every game against our previous Expert bot. A fact we checked by solving the whole small board: on 3x3 boxes the second player wins with perfect play, 6 boxes to 3.",
  halma: "From each position the bots play hundreds (Expert: 2,500) of quick practice games, each two dozen moves deep with both sides mostly taking their longest forward hop, and favour the moves that won most often. Where a practice game stops, the position is scored as a race that also counts pegs left far behind. Long practice games let them see which hop ladders pay off a few turns later. The percentage is the share of wins: a rough guide, not a measured probability. In our tests the new Expert bot won 12 of 16 games against our previous Expert bot. They race well but don't plan blocking strategies.",
  hearts: CARDS("play the rest of the hand out with simple rules, and count the points taken"),
  spades: CARDS("play the rest of the hand out with simple partnership rules, and add up the team's score"),
  eights: CARDS("play the hand out with simple rules, and count how often they win"),
  dominoes: CARDS("play the hand out with simple rules, and count how often they win"),
  gin: "The bots play by rules of thumb rather than search: take the upcard only when it fits a meld or clearly cuts deadwood, discard the card whose loss leaves the least deadwood, and knock as soon as it is safe enough. The Expert bot also keeps cards that could still form melds and avoids feeding the opponent.",
  liars:
    "A bot sees only its own dice. For any bid it works out the chance the bid is true from its own dice plus the odds for the opponent's hidden dice; the Club and Expert bots also read the opponent's bids, and the Expert bluffs now and then. Percentages are the bots' estimates.",
  ludo: "Each play is judged by the position it leaves (progress, safety, rivals sent home). The Club and Expert bots also look one roll ahead, averaging over the six numbers the next player might roll. Percentages are rough chances to win from that estimate.",
  ur: "Each play is judged by the position it leaves (race count, danger, the middle rosette). The Expert bot also looks one roll ahead, averaging over every roll by how likely it is. Percentages are rough chances to win from that estimate.",
  yacht:
    "Re-rolls are judged by the exact odds: for every choice of dice to keep, the bot averages over every way the other dice can land, through the rolls left. Scoring a box weighs its points against what that box usually earns. The Beginner bot skips the odds.",
};

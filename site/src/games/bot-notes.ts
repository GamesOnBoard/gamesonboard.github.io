/**
 * "How the bots play" for each game page: how the bots choose moves, what
 * their percentages mean, and how strong they are. Shown in the Rules drawer
 * and behind the "How?" link by the win-chance meter. Keep these honest:
 * players of these games will check them.
 */
const SEARCH = (what: string, strength: string) =>
  `The bots look several moves ahead for both sides (alpha-beta search), following every capture to the end (where the game has captures) so they don't stop counting halfway through an exchange. They score the positions they reach by ${what}. The percentage turns that score into a rough chance to win: it is the bot's opinion, not a measured probability. ${strength}`;

const MCTS = (extra: string, strength: string) =>
  `From each position the bots play thousands of quick practice games${extra}, and favour the moves that won most often. The percentage is that share of wins: a rough guide, not a measured probability. ${strength}`;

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
  gomoku: MCTS(" near the stones already played", "They never miss a four, but their opening and long-range plans are those of a casual player."),
  hex: MCTS(", scoring each by the shortest path each side still needs", "They play sensibly but are far from strong Hex programs."),
  mancala: SEARCH("the seeds in each store and on each side", "The Expert bot looks many sowings ahead and plays a strong game."),
  morris: SEARCH("pieces, mill threats and mobility", "The Expert bot plays a sound game; the placing phase is where its choices are least certain."),
  dots: MCTS(", taking boxes and avoiding the third side of a box when they can", "They know the basic chain rules but not every endgame trick of strong players."),
  halma: MCTS(", favouring long forward jumps", "They race sensibly but don't plan blocking strategies."),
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

import { FOSTER_HOYLE, type StrategyGuide } from "../../core/guide";

/** Nine Men's Morris strategy in our own words. */
export const morrisGuide: StrategyGuide = {
  intro:
    "Morris looks like tic-tac-toe, but it is about mobility. Closing a mill feels good, yet a player who cannot move loses outright. With perfect play the standard game is a draw, so wins come from traps set during placement.",
  sections: [
    {
      id: "placement",
      title: "Placing: stay flexible",
      lead: "The first phase decides the shape of the whole game.",
      points: [
        "Do not rush to close a mill while placing. A quick mill often leaves your pieces bunched and stuck.",
        "Points where lines cross, such as the middle of each side on the middle square, have four neighbours. Corners have only two.",
        "Spread across the board so you have moves later, and block your opponent's two-in-a-rows as they appear.",
      ],
      tags: ["Build up", "Block"],
    },
    {
      id: "threats",
      title: "Threats and double threats",
      lead: "One threat can be blocked; two at once usually cannot.",
      points: [
        "Set up a piece that could finish two different mills. The opponent can only stop one.",
        "Watch for the same trick against you: a piece that sits on two of your opponent's half-built lines.",
        "When you remove a piece, take one that breaks a threat or a future mill, not just any piece.",
      ],
      tags: ["Threaten a mill", "Double threat", "Close a mill", "Allows a threat"],
    },
    {
      id: "running-mill",
      title: "The running mill",
      lead: "The strongest pattern in the moving phase.",
      points: [
        "A running mill (also called a double mill) is a set of pieces where one piece can step between two mills, closing one every turn.",
        "Even opening a single mill and closing it again next turn wins a piece each time, if the opponent cannot block the gap.",
        "Build one before your opponent runs out of moves to stop it.",
      ],
      tags: ["Open a mill"],
    },
    {
      id: "endgame",
      title: "Blocking and the endgame",
      lead: "Two ways to win: leave the opponent with two pieces, or with no legal move.",
      points: [
        "Count your opponent's moves. Taking away the last free point can win even when you have fewer pieces.",
        "When a player is down to three pieces they may fly to any empty point (unless the No flying rule is set). Three flying pieces are dangerous, so do not let the opponent keep two open lines.",
        "With more pieces against a flying player, make sure every one of their potential mills is blocked before you attack.",
      ],
      tags: ["Fly"],
    },
    {
      id: "removals",
      title: "Choosing what to remove",
      lead: "A mill wins a piece, but which piece matters as much as the mill.",
      points: [
        "Pieces standing in a closed mill are protected: you can only take one if every enemy piece is in a mill.",
        "First take a piece that is one step from closing a mill, so the threat disappears with it.",
        "Next best is a piece that blocks one of your own half-built lines. Removing it reopens your threat.",
        "Late in the game, take the piece that gives your opponent room to move. A player with no legal move loses, whatever the count.",
      ],
    },
    {
      id: "count",
      title: "Count pieces in hand",
      lead: "In the placing phase, the last piece placed often decides a race.",
      points: [
        "Both sides place the same number of pieces, so whoever moves second places the last one. That last piece can block or close a line with no reply.",
        "If you are about to run out of pieces in hand, make sure your own pieces on the board still have free neighbours for the moving phase.",
        "A two-in-a-row with its third point empty is worth more while your opponent has pieces in hand to block it, so build several at once rather than one at a time.",
      ],
    },
    {
      id: "mistakes",
      title: "Common beginner mistakes",
      lead: "",
      points: [
        "Closing an early mill and leaving pieces with nowhere to move.",
        "Filling corners first, which have the fewest neighbours.",
        "Removing a random piece instead of the one that breaks a threat.",
      ],
    },
  ],
  sources: [
    { ...FOSTER_HOYLE, note: "Covers Morris (under Morelles) and its rules. Public domain in the US." },
    {
      title: "Solving Nine Men's Morris (Games of No Chance, MSRI vol. 29)",
      by: "Ralph Gasser, 1996",
      use: "ideas-only",
      note: "The fact that the standard game is a draw with perfect play.",
      url: "https://library2.msri.org/books/Book29/files/gasser.pdf",
    },
  ],
};

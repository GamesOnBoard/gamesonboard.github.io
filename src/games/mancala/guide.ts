import type { StrategyGuide } from "../../core/guide";

/** Mancala (Kalah and Oware) strategy in our own words. */
export const mancalaGuide: StrategyGuide = {
  intro:
    "Mancala games are counting games. Every move is fully visible, so the stronger player is simply the one who counts further ahead: where each pit's seeds will land, what that leaves for the opponent, and what comes back after. Kalah rewards free turns and captures; Oware rewards patience and building a big house.",
  sections: [
    {
      id: "free-turns",
      title: "Kalah: chain free turns",
      lead: "Ending in your own store earns another move.",
      points: [
        "A pit holding exactly as many seeds as its distance from your store ends there. The pit next to the store needs one seed, the one before it two, and so on.",
        "Play the free turns nearest the store first. Sowing from further back adds seeds to the closer pits and spoils their count.",
        "Several free turns in a row can reshape the board before your opponent moves at all.",
      ],
      tags: ["Extra turn", "Lines up a free turn"],
    },
    {
      id: "captures",
      title: "Kalah: captures",
      lead: "Ending in one of your own empty pits takes the seeds opposite.",
      points: [
        "Look for an empty pit on your side facing a full pit on theirs, and a pit that can reach it exactly.",
        "Before each move, check whether you leave such a capture for the opponent. Their empty pits are your danger spots.",
        "Sometimes the best defence is to move the threatened seeds, even with a dull move.",
      ],
      tags: ["Capture", "Leaves a capture", "Nothing to grab"],
    },
    {
      id: "hoard",
      title: "Kalah: hoard and end the game",
      lead: "When one side runs out, the other keeps what is left.",
      points: [
        "Keeping a large pile in the pit nearest your store is hard for the opponent to capture and keeps your options open.",
        "Late in the game, count the totals. If emptying your side quickly gives the opponent less than you already hold, do it.",
        "In the version computers have solved (where ending in an empty pit always captures), the first player wins by 10 seeds with perfect play.",
      ],
    },
    {
      id: "oware",
      title: "Oware: houses, feeding and the big pile",
      lead: "Captures happen on the opponent's side, where a pit you end in holds 2 or 3.",
      points: [
        "Pits on the opponent's side holding 1 or 2 seeds are targets. Your own pits with 1 or 2 are their targets.",
        "A captured pit also takes the pits before it that hold 2 or 3, so a run of small pits can fall all at once.",
        "Strong players slowly build one huge pit. With 12 or more seeds it laps the whole board and can capture several pits in one move.",
        "You must leave your opponent something to play, and taking every seed they have is not allowed, so plan the final captures.",
        "Computers have shown that Oware is a draw with perfect play.",
      ],
      tags: ["No clean sweep"],
    },
    {
      id: "quiet",
      title: "Kalah: moves that wait",
      lead: "When no free turn or capture is on, keep seeds home and spoil nothing.",
      points: [
        "A quiet move that stops short of the opponent's side keeps those seeds counting for you if the game ends suddenly.",
        "Moving a small pit far from your store often changes the counts of several pits at once. Check that you have not just broken a free turn you were saving.",
        "Count the opponent's options after your move. A quiet move that removes their free turn or capture is worth more than any seed you could take.",
        "Watch the seed totals: once you hold more than half of all seeds in your store, the game is won.",
      ],
      tags: ["Build up"],
    },
    {
      id: "mistakes",
      title: "Common beginner mistakes",
      lead: "",
      points: [
        "Sowing from a far pit and spoiling a free turn closer to the store.",
        "Leaving an empty pit opposite a big enemy pile, or the other way round.",
        "Not counting the end: emptying your side when the opponent still holds more seeds.",
      ],
    },
  ],
  sources: [
    {
      title: "Solving Kalah (ICGA Journal 23(3))",
      by: "G. Irving, J. Donkers and J. Uiterwijk, 2000",
      use: "ideas-only",
      note: "The fact that the four-seed game is a first-player win with perfect play.",
    },
    {
      title: "Solving Awari with Parallel Retrograde Analysis",
      by: "J. Romein and H. Bal, 2002",
      use: "ideas-only",
      note: "The fact that Oware (Awari) is a draw with perfect play.",
    },
    {
      title: "Our analysis of the game",
      by: "OnBoard, 2026",
      use: "ours",
      note: "Counting, free-turn and capture principles as our bot plays them.",
    },
  ],
};

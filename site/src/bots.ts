/** The two bot players, drawn as small flat avatars whose expression follows the game. */

export type Mood = "happy" | "neutral" | "worried" | "win" | "sad";

export interface BotLook {
  face: string;
  feature: string;
  ring: string;
}

const LOOK: BotLook[] = [
  // Dark side's bot: charcoal face, ivory features
  { face: "#22262b", feature: "#f6f1e7", ring: "#3a4047" },
  // Light side's bot: ivory face, charcoal features
  { face: "#f6f1e7", feature: "#22262b", ring: "#d6ccb8" },
];

export function botSvg(player: number | BotLook, mood: Mood, thinking: boolean): string {
  const c = typeof player === "number" ? LOOK[player] : player;
  const f = c.feature;
  const lookX = thinking ? 3 : 0;
  const lookY = thinking ? -3 : 0;
  let eyes: string;
  let mouth: string;
  switch (mood) {
    case "happy":
    case "win":
      eyes = `<path d="M23 31 q5 -6 10 0 M39 31 q5 -6 10 0" stroke="${f}" stroke-width="3.2" fill="none" stroke-linecap="round"/>`;
      mouth = `<path d="M28 43 q8 ${mood === "win" ? 8 : 5} 16 0" stroke="${f}" stroke-width="3.2" fill="none" stroke-linecap="round"/>`;
      break;
    case "worried":
    case "sad":
      eyes = `<rect x="24" y="28" width="8" height="6" rx="3" fill="${f}"/><rect x="40" y="28" width="8" height="6" rx="3" fill="${f}"/>
        <path d="M23 24 l9 2 M49 24 l-9 2" stroke="${f}" stroke-width="2.6" stroke-linecap="round"/>`;
      mouth = `<path d="M29 ${mood === "sad" ? 47 : 45} q7 ${mood === "sad" ? -6 : -3} 14 0" stroke="${f}" stroke-width="3.2" fill="none" stroke-linecap="round"/>`;
      break;
    default:
      eyes = `<rect x="${24 + lookX}" y="${26 + lookY}" width="8" height="10" rx="4" fill="${f}"/><rect x="${40 + lookX}" y="${26 + lookY}" width="8" height="10" rx="4" fill="${f}"/>`;
      mouth = thinking
        ? `<circle cx="36" cy="44" r="2.6" fill="${f}"/>`
        : `<path d="M30 44 h12" stroke="${f}" stroke-width="3.2" stroke-linecap="round"/>`;
  }
  return `<svg viewBox="0 0 72 72" class="bot-svg${thinking ? " is-thinking" : ""}" role="img">
    <line x1="36" y1="8" x2="36" y2="2" stroke="${c.ring}" stroke-width="3" stroke-linecap="round"/>
    <circle class="antenna" cx="36" cy="3" r="3" fill="${thinking ? "#e5484d" : c.ring}"/>
    <rect x="8" y="9" width="56" height="54" rx="20" fill="${c.face}" stroke="${c.ring}" stroke-width="2"/>
    ${eyes}${mouth}
  </svg>`;
}

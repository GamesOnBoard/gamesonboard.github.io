/** The two bot characters, drawn as inline SVG so they can change mood. */

export type Mood = "happy" | "neutral" | "worried" | "win" | "sad";

const LOOK = [
  // Dark side's bot: ink body, coral trim, cyan eyes
  { body: "#2a2660", trim: "#ff5a5f", screen: "#12102e", eye: "#7cf4e3", line: "#12102e" },
  // Light side's bot: cream body, tangerine trim, amber eyes
  { body: "#fff6e3", trim: "#ff9f1c", screen: "#12102e", eye: "#ffd23f", line: "#12102e" },
];

export function botSvg(player: 0 | 1, mood: Mood, thinking: boolean): string {
  const c = LOOK[player];
  const eyesY = thinking ? 52 : 57;
  const eyeDx = thinking ? 4 : 0;
  let eyes: string;
  let mouth: string;
  let extra = "";
  switch (mood) {
    case "happy":
    case "win":
      eyes = `<path d="M44 ${eyesY + 3} q8 -11 16 0 M80 ${eyesY + 3} q8 -11 16 0" stroke="${c.eye}" stroke-width="5" fill="none" stroke-linecap="round"/>`;
      mouth =
        mood === "win"
          ? `<path d="M54 68 q16 18 32 0 z" fill="${c.eye}"/>`
          : `<path d="M56 70 q14 11 28 0" stroke="${c.eye}" stroke-width="5" fill="none" stroke-linecap="round"/>`;
      extra = `<circle cx="40" cy="70" r="5" fill="${c.trim}" opacity=".7"/><circle cx="100" cy="70" r="5" fill="${c.trim}" opacity=".7"/>`;
      break;
    case "worried":
    case "sad":
      eyes = `<circle cx="${52 + eyeDx}" cy="${eyesY + 2}" r="6" fill="${c.eye}"/><circle cx="${88 + eyeDx}" cy="${eyesY + 2}" r="6" fill="${c.eye}"/>
        <path d="M43 ${eyesY - 10} l16 5 M97 ${eyesY - 10} l-16 5" stroke="${c.eye}" stroke-width="4" stroke-linecap="round"/>`;
      mouth = `<path d="M56 ${mood === "sad" ? 76 : 74} q14 ${mood === "sad" ? -12 : -7} 28 0" stroke="${c.eye}" stroke-width="5" fill="none" stroke-linecap="round"/>`;
      if (mood === "sad") extra = `<path d="M90 66 q3 6 0 9 q-3 -3 0 -9z" fill="#7cc6ff"/>`;
      break;
    default:
      eyes = `<circle cx="${52 + eyeDx}" cy="${eyesY}" r="7" fill="${c.eye}"/><circle cx="${88 + eyeDx}" cy="${eyesY}" r="7" fill="${c.eye}"/>
        <circle cx="${54 + eyeDx}" cy="${eyesY - 2}" r="2.2" fill="#fff"/><circle cx="${90 + eyeDx}" cy="${eyesY - 2}" r="2.2" fill="#fff"/>`;
      mouth = thinking
        ? `<circle cx="74" cy="72" r="4" fill="${c.eye}"/>`
        : `<path d="M58 72 h24" stroke="${c.eye}" stroke-width="5" stroke-linecap="round"/>`;
  }
  return `<svg viewBox="0 0 140 132" class="bot-svg${thinking ? " is-thinking" : ""}" role="img">
    <g stroke="${c.line}" stroke-width="4" stroke-linejoin="round">
      <line x1="70" y1="24" x2="70" y2="9"/>
      <circle class="antenna" cx="70" cy="8" r="7" fill="${c.trim}"/>
      <rect x="8" y="46" width="14" height="26" rx="6" fill="${c.trim}"/>
      <rect x="118" y="46" width="14" height="26" rx="6" fill="${c.trim}"/>
      <rect x="34" y="96" width="72" height="34" rx="14" fill="${c.body}"/>
      <rect x="18" y="104" width="22" height="18" rx="8" fill="${c.trim}"/>
      <rect x="100" y="104" width="22" height="18" rx="8" fill="${c.trim}"/>
      <rect x="20" y="22" width="100" height="76" rx="24" fill="${c.body}"/>
      <rect x="30" y="33" width="80" height="54" rx="16" fill="${c.screen}"/>
    </g>
    <circle cx="70" cy="113" r="6" fill="${c.trim}"/>
    ${eyes}${mouth}${extra}
  </svg>`;
}

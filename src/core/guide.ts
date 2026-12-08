/**
 * A game's strategy guide: principles a newcomer can learn from, written in
 * OnBoard's own words, with the sources the ideas come from.
 *
 * Ideas, principles and facts are free to use; wording, diagrams and specific
 * selections are not. So every line here is our own phrasing, and each source
 * says how we used it.
 */
export interface GuideSection {
  id: string;
  title: string;
  /** One line under the heading. */
  lead: string;
  points: string[];
  /**
   * Strategy tag labels (as the game's explain.ts emits them) that this
   * section teaches. A bot move showing one of these tags links here.
   */
  tags?: string[];
}

export type SourceUse =
  /** Public domain in the US: free to quote, though we still paraphrase. */
  | "public-domain"
  /** Under copyright or unclear: we use only the facts and ideas, never the wording. */
  | "ideas-only"
  /** Our own analysis or observation of the bots' play. */
  | "ours";

export interface GuideSource {
  title: string;
  /** Author and year, e.g. "R. F. Foster, 1914". */
  by: string;
  use: SourceUse;
  /** What we took from it. */
  note: string;
  url?: string;
}

export interface StrategyGuide {
  /** Two or three sentences: what the game is really about. */
  intro: string;
  sections: GuideSection[];
  sources: GuideSource[];
}

/** The guide section that teaches a strategy tag, if any. */
export function sectionForTag(guide: StrategyGuide | undefined, label: string): GuideSection | undefined {
  return guide?.sections.find((s) => s.tags?.includes(label));
}

export const SOURCE_USE_LABEL: Record<SourceUse, string> = {
  "public-domain": "Public domain",
  "ideas-only": "Ideas only",
  ours: "Our analysis",
};

// Shared sources, cited by several games.
export const FOSTER_HOYLE: GuideSource = {
  title: "Foster's Complete Hoyle: An Encyclopedia of Games",
  by: "R. F. Foster, 1914 edition",
  use: "public-domain",
  note: "Rules and advice on play from before 1931, so public domain in the US.",
  url: "https://www.gutenberg.org/ebooks/53881",
};

export const HOFFMANN_HOYLE: GuideSource = {
  title: "Hoyle's Games Modernized",
  by: "Professor Hoffmann (ed.), 1909",
  use: "public-domain",
  note: "Its hints for play are public domain in the US.",
  url: "https://www.gutenberg.org/ebooks/39445",
};

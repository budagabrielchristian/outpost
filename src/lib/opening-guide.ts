/** An AI study guide for one opening (see /api/openings/guide). */
export type OpeningGuide = {
  eco: string;
  name: string;
  side: "w" | "b";
  overview: string;
  plans: { white: string[]; black: string[] };
  pawnStructure: string;
  traps: { name: string; moves: string[]; idea: string }[];
  keyLines: { name: string; moves: string[]; idea: string }[];
  mistakes: string[];
  resources: { kind: "video" | "article" | "book" | "course"; title: string; query: string }[];
};

/** Search pages the player opens themselves. Nothing is fetched or copied from these sites. */
export function resourceLink(r: OpeningGuide["resources"][number]) {
  const q = encodeURIComponent(r.query);
  if (r.kind === "video") return { href: `https://www.youtube.com/results?search_query=${q}`, site: "YouTube" };
  return { href: `https://www.google.com/search?q=${q}`, site: "the web" };
}

/** Free community studies of this opening on Lichess. */
export const lichessStudies = (name: string) => `https://lichess.org/study/search?q=${encodeURIComponent(name.split(":")[0])}`;

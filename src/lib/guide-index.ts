import INDEX from "@/lib/data/opening-index.json";

/** The list of our opening guides. Kept apart from guides.ts so server code can read it too. */
export type GuideCard = {
  slug: string;
  name: string;
  eco: string;
  side: "w" | "b";
  /** Rating from which it's worth the study time. */
  from: number;
  style: "sharp" | "solid";
  moves: string;
  lessons: number;
  traps: number;
  game: boolean;
  overview: string;
};

export const GUIDES = INDEX as GuideCard[];

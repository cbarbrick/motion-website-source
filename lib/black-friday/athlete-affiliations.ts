// Competitive affiliations, not organization sponsorships.
// Logo sources: docs/homepage-athletes.md.
export const ATHLETE_AFFILIATIONS = [
  { id: "ufc", name: "UFC", image: "/black-friday/affiliations/ufc.svg", width: 126, height: 44 },
  { id: "bkfc", name: "BKFC", image: "/black-friday/affiliations/bkfc.webp", width: 166, height: 40 },
  { id: "formula-drift", name: "Formula Drift", image: "/black-friday/affiliations/formula-drift.svg", width: 193, height: 55 },
] as const;

export type AthleteAffiliationId = (typeof ATHLETE_AFFILIATIONS)[number]["id"];

import { ATHLETES } from "./community";

// Current homepage order. Connor restored November 19, 2026.
// Source details and outstanding affiliation confirmations: docs/homepage-athletes.md.
const HOME_ATHLETE_ORDER = [
  "tommy-mcmillen", "andy-glaze", "christine-ferea", "brendan-allen", "connor-osullivan",
] as const satisfies readonly (typeof ATHLETES)[number]["slug"][];

export const HOME_ATHLETES = HOME_ATHLETE_ORDER.flatMap(slug => ATHLETES.filter(athlete => athlete.slug === slug));

import { ATHLETES } from './community'

export type TeamAthlete = (typeof ATHLETES)[number]

export type AthleteFilm = {
  src: string
  poster: string
  label: string
  sourceUrl: string
  sourceLabel: string
  position?: string
}

const films: Record<TeamAthlete['slug'], AthleteFilm> = {
  'tommy-mcmillen': {
    src: '/athlete-landings/tommy-mcmillen-competition.mp4',
    poster: '/athlete-landings/tommy-mcmillen-competition-poster.jpg',
    label: 'Tommy McMillen fight film',
    sourceUrl: 'https://www.youtube.com/watch?v=pu4iOFc2xEo',
    sourceLabel: 'Watch Tommy’s UFC highlights',
  },
  'andy-glaze': {
    src: '/athlete-landings/andy-glaze-competition.mp4',
    poster: '/athlete-landings/andy-glaze-competition-poster.jpg',
    label: 'Andy Glaze race film',
    sourceUrl: 'https://www.youtube.com/watch?v=g1fvO9bEQWU',
    sourceLabel: 'Watch Andy’s Moab 240 race',
    position: '50% 28%',
  },
  'christine-ferea': {
    src: '/athlete-landings/christine-ferea-competition.mp4',
    poster: '/athlete-landings/christine-ferea-competition-poster.jpg',
    label: 'Christine Ferea fight film',
    sourceUrl: 'https://www.youtube.com/watch?v=hLmZ20ZTtR8',
    sourceLabel: 'Watch Christine’s BKFC fight',
  },
  'brendan-allen': {
    src: '/athlete-landings/brendan-allen-ufc-fight.mp4',
    poster: '/athlete-landings/brendan-allen-ufc-fight-poster.jpg',
    label: 'Brendan Allen fight film',
    sourceUrl: 'https://www.youtube.com/watch?v=10JMrj3haMA',
    sourceLabel: 'Watch Brendan’s UFC highlights',
  },
  'kai-kamaka': {
    src: '/athlete-landings/kai-kamaka-competition.mp4',
    poster: '/athlete-landings/kai-kamaka-competition-poster.jpg',
    label: 'Kai Kamaka III fight film',
    sourceUrl: 'https://www.youtube.com/watch?v=fDUH4rTYMNo',
    sourceLabel: 'Watch Kai’s Bellator fight',
  },
  'connor-osullivan': {
    src: '/athlete-landings/connor-osullivan-competition.mp4',
    poster: '/athlete-landings/connor-osullivan-competition-poster.jpg',
    label: 'Connor O’Sullivan drift film',
    sourceUrl: 'https://www.youtube.com/watch?v=3rlyqCjgMfQ',
    sourceLabel: 'Watch Connor’s Formula Drift competition',
  },
}

// Branding for the read-only referral display. These codes do not register
// affiliate accounts, set cookies, change cart attributes, or apply discounts.
const displayCodes: Record<TeamAthlete['slug'], string> = {
  'tommy-mcmillen': 'TOMMY',
  'andy-glaze': 'GLAZE',
  'christine-ferea': 'MISFIT',
  'brendan-allen': 'ALLIN',
  'kai-kamaka': 'KAIBOI',
  'connor-osullivan': 'OSULLY',
}

export function athleteLandingPath(slug: string) {
  return slug === 'brendan-allen' ? '/brendan-allen' : `/athletes/${slug}`
}

export function findTeamAthlete(slug: string) {
  return ATHLETES.find(athlete => athlete.slug === slug)
}

// All athletes share the same offer display. Existing link-based attribution
// stays separate, including Brendan's already configured ALLIN behavior.
export function athleteLandingContent(athlete: TeamAthlete) {
  const isBrendan = athlete.slug === 'brendan-allen'
  return {
    isBrendan,
    firstName: athlete.name.split(' ')[0],
    surname: athlete.name.split(' ').slice(1).join(' '),
    portrait: isBrendan
      ? '/athlete-landings/brendan-allen-clean-2026-11-11.png'
      : `/athlete-landings/${athlete.slug}-feature-2026-11-19.webp`,
    portraitAlt: isBrendan
      ? 'Brendan Allen with MOTION pouches. When taking MOTION you gotta be all in.'
      : `${athlete.name} in a dark, cyan-lit MOTION feature portrait`,
    portraitCaption: isBrendan ? undefined : athlete.name,
    film: films[athlete.slug],
    referralOffer: { code: displayCodes[athlete.slug], athleteName: athlete.name, displayOnly: !isBrendan },
  }
}

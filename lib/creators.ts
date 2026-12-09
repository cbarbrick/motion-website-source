import { RETURN_POLICY_FAQ } from '@/lib/return-policy'

// Influencer / creator landing pages. Each creator gets a co-branded page at /c/<slug> that is NOT
// in the nav — it's shared only via the creator's own link. Add a creator = add an entry here plus
// drop their assets in public/creators/<slug>/. The page (app/c/[slug]/page.tsx) renders from this.

export interface ViralVideo {
  src: string      // /creators/<slug>/viral-N.mp4 (downloaded, self-hosted)
  thumb: string    // poster image
  plays: number    // view count, for the "X views" badge
  label?: string   // optional caption/title
}

export interface Creator {
  slug: string
  name: string          // "Fred"
  handle: string        // "@fred_talks_fighting"
  tagline: string       // hero sub-line
  blurb: string         // short "why MOTION" paragraph
  accent: string        // the creator's brand accent color (co-branded with MOTION cyan)
  hero: string          // transparent cutout PNG (kept for OG image)
  photo: string         // full photo used as the faded page background
  bgPos?: string        // object-position for the bg photo (default '50% 22%')
  bgPosMobile?: string  // object-position for the bg photo on mobile (<900px); falls back to bgPos
  avatar: string        // square face crop for the collab-bar profile pic
  avatarPos?: string    // object-position for the round avatar (default '50% 18%')
  testimonial: string   // testimonial video (mp4)
  testimonialPoster: string // poster frame shown before the testimonial plays
  testimonialAspect?: string // CSS aspect-ratio for the video box (default '9 / 16' vertical); use e.g. '16 / 9' for landscape
  testimonialMaxW?: number   // max width in px for the video (default 340 for vertical)
  discountCode: string  // auto-applied at checkout, e.g. "FRED"
  discountPct: number   // for display, e.g. 15
  socials: { youtube?: string; instagram?: string; tiktok?: string }
  viral: ViralVideo[]   // top viral videos to showcase
  quote: { text: string; author: string }
  reasons: { title: string; body: string }[] // "why I take MOTION"
  hideScarcity?: boolean // hide the "Launch batch — limited first run" bar in the buy box on this page
  discountNote?: string // overrides the "{name}'s discount, applied automatically" line (e.g. "Code STEVE — applied automatically at checkout")
  promoBar?: string     // optional top bar, e.g. "Code STEVE applied — 50% off your first box"
  intro?: { line: string; deal?: string; sub: string } // optional punchy hero over the photo ("Steve sent you.")
  faqs?: { q: string; a: string }[]      // optional custom FAQ; falls back to the default set
  // Buy-section upgrades (from the v2 partner-page design)
  pcardPill?: string        // corner pill on the product card, e.g. "Nicotine Free"
  pcardMini?: string[]      // mini-stat bar along the bottom of the product card
  productEyebrow?: string   // buy-panel eyebrow, e.g. "The Ultimate Performance Pouch"
  productTitle?: string     // buy-panel product title
  productDesc?: string      // buy-panel description
  productBullets?: string[] // buy-panel feature bullets
  about?: { role: string; heading: string; paragraphs: string[]; ctaLabel?: string; ctaHref?: string }
  proof?: { items: { k: string; v: string }[]; moreLabel?: string; moreHref?: string }
}

export const CREATORS: Record<string, Creator> = {
  fred: {
    slug: 'fred',
    name: 'Fred',
    handle: '@fred_talks_fighting',
    tagline: 'Fred runs on MOTION.',
    blurb:
      'Clean focus, real energy, zero nicotine. The pouch Fred keeps in rotation for filming, training, and staying locked in, with his discount applied automatically, just for his people.',
    accent: '#e23b3b', // Fred's red (co-branded with MOTION cyan)
    hero: '/creators/fred/fred-hero.png',
    photo: '/creators/fred/fred-photo.jpg',
    avatar: '/creators/fred/fred-avatar.jpg',
    testimonial: '/creators/fred/testimonial.mp4',
    testimonialPoster: '/creators/fred/testimonial-poster.jpg',
    discountCode: 'FRED',
    discountPct: 15,
    socials: {
      youtube: 'https://www.youtube.com/@fred_talks_fighting',
      instagram: 'https://www.instagram.com/fred_talks_fighting',
      tiktok: 'https://www.tiktok.com/@fred_talks_fighting',
    },
    viral: [
      { src: '/creators/fred/viral-1.mp4', thumb: '/creators/fred/viral-1-thumb.jpg', plays: 404500, label: 'Gypsy Crusader on fighting King Azoulay' },
      { src: '/creators/fred/viral-2.mp4', thumb: '/creators/fred/viral-2-thumb.jpg', plays: 128897, label: 'King Azoulay on fighting the Gypsy Crusader' },
      { src: '/creators/fred/viral-3.mp4', thumb: '/creators/fred/viral-3-thumb.jpg', plays: 83415, label: 'King Azoulay sends a message' },
    ],
    quote: {
      text: 'I’m on the road covering fights most weeks, and the schedule is relentless. MOTION has genuinely become part of my routine. It keeps me locked in from the first interview of the day to the main event.',
      author: 'Fred Beck · Fred Talks Fighting',
    },
    reasons: [
      { title: 'Sustained focus', body: 'Long fight nights need energy that doesn’t drop off halfway through.' },
      { title: 'Clarity on camera', body: 'Interviews demand I’m switched on every time, and MOTION helps me stay that way.' },
      { title: 'Convenience', body: 'Easy to use anywhere. I can take one ringside, in the car, or mid-edit.' },
    ],
  },

  steve: {
    slug: 'steve',
    name: 'SteveWillDoIt',
    handle: '@stevewilldoit',
    tagline: 'SteveWillDoIt runs on MOTION.',
    blurb:
      'Clean focus, real energy, zero nicotine: the pouch Steve keeps on him for filming, late nights, and staying locked in. His discount is applied automatically, just for his people.',
    accent: '#00befe', // MOTION cyan (brand color) — used across the hero + buy box
    hero: '/creators/steve/steve-photo.jpg',
    photo: '/creators/steve/steve-photo.jpg',
    // Pan Steve to the left on mobile so the centered can render doesn't cover his face.
    bgPosMobile: '78% 14%',
    avatar: '/creators/steve/steve-avatar.webp',
    avatarPos: '48% 6%', // show his full head (the default crop cuts his hairline)
    testimonial: '/creators/steve/testimonial.mp4',
    testimonialPoster: '/creators/steve/testimonial-poster.jpg',
    testimonialAspect: '1920 / 975', // the clip is landscape (2:1) — match it so there are no black bars
    testimonialMaxW: 720,
    discountCode: 'STEVE',
    discountPct: 15,
    socials: {
      youtube: 'https://www.youtube.com/@SteveWillDoit',
      instagram: 'https://www.instagram.com/stevewilldoit',
      tiktok: 'https://www.tiktok.com/@stevewilldoit',
    },
    viral: [],
    quote: {
      // PLACEHOLDER — swap for Steve's own approved words before this goes wide.
      text: 'I’m filming nonstop and the days are long. MOTION is what keeps me dialed in without the nicotine: clean energy, no crash, and I can take one anywhere.',
      author: 'SteveWillDoIt',
    },
    reasons: [
      { title: 'Locked in for filming', body: 'Long shoot days need energy that holds up from the first take to the last.' },
      { title: 'Clean, no nicotine', body: 'All the focus and drive, none of the nicotine. That’s the whole point.' },
      { title: 'Take it anywhere', body: 'Discreet and hands-free. One goes in whether I’m on set, on the road, or live.' },
    ],
    hideScarcity: true,
    discountNote: 'Cyber Monday pouch offers applied automatically',
    promoBar: 'Cyber Monday: 35% off one-time pouches or 50% off your first subscription box',
    intro: {
      line: 'Steve sent you.',
      deal: '50% off your first box',
      sub: 'Eight active ingredients, zero nicotine, zero tobacco. First-box savings apply automatically.',
    },
    pcardPill: 'Nicotine Free',
    pcardMini: ['Clean energy', '8 active ingredients', 'Zero nicotine', '20 pouches'],
    productEyebrow: 'The Ultimate Performance Pouch',
    productTitle: 'MOTION Nootropic Performance Pouches',
    productDesc: 'Nicotine-free focus and clean energy: eight active ingredients in a discreet pouch. No crash, no jitters, no nicotine.',
    productBullets: [
      'Sharp focus & clean, steady energy',
      'No crash, no jitters. Comes down smooth',
      '100% nicotine-free · zero tobacco',
      '8-ingredient blend · 20 pouches per can',
    ],
    about: {
      role: 'MOTION Partner',
      heading: 'Steve × MOTION',
      paragraphs: [
        "Steve isn't a sponsor. He's a partner in MOTION, and this is where his crowd lands.",
        "Save 50% on your first subscription box, or save 35% on one-time pouches. Same eight active ingredients, zero nicotine and zero tobacco.",
      ],
      ctaLabel: 'Lock in 50% off',
      ctaHref: '#get',
    },
    proof: {
      items: [
        { k: 'Zero Nicotine', v: 'Not a nicotine product' },
        { k: 'Zero Tobacco', v: 'Plant-based fleece pouch' },
        { k: '8 active ingredients', v: 'Nootropics, adaptogens, natural caffeine' },
        { k: 'Easy to use', v: 'Follow the directions and warnings on your can' },
      ],
      moreLabel: 'See the formula',
      moreHref: '/science',
    },
    faqs: [
      { q: 'Is there nicotine in it?', a: 'No. Zero nicotine, zero tobacco. MOTION contains guarana seed extract (natural caffeine), green coffee bean extract (natural caffeine), Alpha-GPC, Citicoline, L-Theanine, Rhodiola, Panax Ginseng, and B12. The two caffeine sources provide 40mg per pouch combined.' },
      { q: 'How do the Cyber Monday offers work?', a: 'One-time pouch orders receive 35% off. Get 50% off the first box of a subscription, whether you have ordered before or not. Offers apply separately and do not stack on the same items. Discounts apply automatically.' },
      { q: 'What happens after the first box?', a: 'Five cans renew at $44.95 every month until canceled, plus any applicable shipping and tax. Other box sizes show their renewal amount before checkout. Skip, change flavor, or cancel from your account anytime.' },
      { q: 'What is your return policy?', a: RETURN_POLICY_FAQ },
    ],
  },
}

export function getCreator(slug: string): Creator | undefined {
  return CREATORS[slug]
}

// Compact "404K" style view formatting.
export function formatViews(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1).replace(/\.0$/, '') + 'M'
  if (n >= 1_000) return Math.round(n / 1_000) + 'K'
  return String(n)
}

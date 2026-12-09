// News / blog article metadata. Body content lives in app/news/content.tsx (keyed by slug).
// FAQs are kept here as the single source of truth — rendered on the page AND emitted as
// FAQPage JSON-LD, so they never drift apart. Add a new article = add an entry here + a body
// block in content.tsx; the hub, routes, sitemap, and footer all read from this list.

import { PRODUCT_USAGE } from './product-usage'

export interface NewsFaq {
  q: string
  a: string
}

export interface NewsArticle {
  slug: string
  title: string // on-page H1
  metaTitle: string // <title> (≤60 char)
  metaDescription: string
  excerpt: string // hub card + OG description
  category: string
  author: string
  datePublished: string // ISO date
  dateModified: string
  keywords: string[]
  faqs: NewsFaq[]
  related: string[] // slugs of related articles
  pillar?: boolean
}

export const ARTICLES: NewsArticle[] = [
  {
    slug: 'nicotine-free-nootropic-pouches-guide',
    title: 'Nicotine-Free Nootropic Pouches: The Complete Guide (2026)',
    metaTitle: 'Nicotine-Free Nootropic Pouches: Complete Guide (2026)',
    metaDescription:
      'What nicotine-free nootropic pouches are, how they work, what’s inside, and whether they’re safe: the complete 2026 guide from MOTION.',
    excerpt:
      'What nicotine-free nootropic pouches are, how they work, what’s inside the good ones, whether they’re safe, and how to choose one worth putting in your body.',
    category: 'The Complete Guide',
    author: 'David Lee Saylor',
    datePublished: '2026-06-29',
    dateModified: '2026-12-01',
    keywords: [
      'nicotine-free nootropic pouches', 'nootropic pouches', 'nicotine-free pouches',
      'energy pouches', 'focus pouches', 'caffeine pouches', 'Zyn alternative',
      'do nicotine-free pouches work', 'are nicotine-free pouches safe',
    ],
    pillar: true,
    related: ['best-nicotine-free-pouches', 'zyn-alternatives', 'l-theanine-and-caffeine'],
    faqs: [
      { q: 'How do I use MOTION pouches?', a: PRODUCT_USAGE },
      { q: 'Are nootropic pouches addictive?', a: 'They don’t contain nicotine, so they don’t carry nicotine’s addictive potential. They do contain caffeine, so use them mindfully like any caffeinated product.' },
      { q: 'How many pouches can I use per day?', a: 'Follow the amount on the label. Most people use a few across the day; start with one to see how you respond.' },
      { q: 'Do they contain tobacco?', a: 'No. Nicotine-free nootropic pouches are tobacco-free as well as nicotine-free.' },
      { q: 'How long do you keep a pouch in?', a: 'Follow the directions on your can. When you’re finished, remove and discard the pouch. Do not swallow the pouch itself.' },
      { q: 'Are they a good alternative to Zyn?', a: 'MOTION and Zyn share a pouch format, but MOTION contains zero nicotine. This comparison concerns format and nicotine content only, not equivalent effects or help with cravings or quitting.' },
    ],
  },
  {
    slug: 'motion-founder-story',
    title: 'Why I Built MOTION: A Founder’s Story',
    metaTitle: 'Why I Built MOTION: David Lee Saylor’s Story',
    metaDescription:
      'From eighth-grade dropout to building a nicotine-free nootropic pouch brand: the story of MOTION founder David Lee Saylor, in his own words.',
    excerpt:
      'From an eighth-grade dropout raised by a teenage single mother to building a clean, nicotine-free pouch: the story of MOTION founder David Lee Saylor, in his own words.',
    category: 'Founder Story',
    author: 'David Lee Saylor',
    datePublished: '2026-06-29',
    dateModified: '2026-06-29',
    keywords: [
      'David Lee Saylor', 'David Lee Saylor MOTION', 'MOTION founder', 'who started MOTION',
      'MOTION pouches founder', 'MOTION story', 'nicotine-free pouch founder',
    ],
    related: ['nicotine-free-nootropic-pouches-guide', 'best-nicotine-free-pouches'],
    faqs: [],
  },
  {
    slug: 'best-nicotine-free-pouches',
    title: 'Best Nicotine-Free Pouches (2026): An Honest Buyer’s Guide',
    metaTitle: 'Best Nicotine-Free Pouches (2026): Honest Buyer’s Guide',
    metaDescription:
      'The best nicotine-free pouches in 2026, compared honestly: MOTION, Nectr, Grinds, Ultra and more. Find the right focus pouch for you.',
    excerpt:
      'The best nicotine-free pouches in 2026, compared honestly: a complete stack, a clinical ingredient, a coffee ritual, or a caffeine-free option. Where each one fits.',
    category: 'Buyer’s Guide',
    author: 'David Lee Saylor',
    datePublished: '2026-06-29',
    dateModified: '2026-12-01',
    keywords: [
      'best nicotine-free pouches', 'best focus pouches', 'best nootropic pouches',
      'nicotine-free Zyn alternative', 'best energy pouches', 'nicotine free pouch comparison',
    ],
    related: ['nicotine-free-nootropic-pouches-guide', 'zyn-alternatives'],
    faqs: [
      { q: 'What is the best nicotine-free pouch overall?', a: 'It depends on your goal. For the most complete and transparent nootropic stack, MOTION is our top pick; for a clinically branded ingredient with wide retail availability, Nectr leads; for coffee lovers, Grinds; for caffeine-free focus, Ultra.' },
      { q: 'Are nicotine-free pouches a good Zyn alternative?', a: 'MOTION and Zyn share a pouch format, but MOTION contains zero nicotine. This comparison concerns format and nicotine content only, not equivalent effects or help with cravings or quitting.' },
      { q: 'Do nicotine-free pouches have caffeine?', a: 'Most do, from natural sources like guarana or added caffeine, though some (like Ultra) are caffeine-free. Always check the per-pouch amount so you can moderate your intake.' },
      { q: 'Which nicotine-free pouch has the cleanest ingredients?', a: 'Look for clearly listed ingredients, sugar-free formulas, and a non-synthetic pouch material. MOTION has a plant-based pouch and eight active ingredients, including guarana seed extract and green coffee bean extract, which provide 40mg of natural caffeine per pouch combined.' },
      { q: 'Are nicotine-free pouches safe?', a: 'For most healthy adults they’re considered low-risk, since they contain no nicotine or tobacco. They do contain caffeine (unless labeled caffeine-free), and aren’t intended for those who are pregnant, nursing, or caffeine-sensitive. Check with your doctor if you have a medical condition.' },
    ],
  },
  {
    slug: 'l-theanine-and-caffeine',
    title: 'L-Theanine and Caffeine: The Science Behind Clean, Crash-Free Focus',
    metaTitle: 'L-Theanine and Caffeine: The Science of Clean Focus',
    metaDescription:
      'Why L-theanine and caffeine work better together: the research-backed combo behind clean, crash-free focus, and how MOTION uses it.',
    excerpt:
      'Caffeine gives you the lift; L-theanine makes it feel clean. Why this research-backed pairing is the foundation of crash-free focus, and the MOTION formula.',
    category: 'Ingredient Science',
    author: 'David Lee Saylor',
    datePublished: '2026-06-29',
    dateModified: '2026-12-01',
    keywords: [
      'l-theanine and caffeine', 'l-theanine caffeine combo', 'caffeine without jitters',
      'clean energy no crash', 'l-theanine benefits', 'best nootropic combo for focus', 'caffeine and focus',
    ],
    related: ['nicotine-free-nootropic-pouches-guide', 'best-nicotine-free-pouches'],
    faqs: [
      { q: 'Does L-theanine cancel out caffeine?', a: 'No. L-theanine doesn’t block caffeine’s energy. It complements it. Research suggests it smooths the jittery, anxious edge while keeping (and in some measures improving) the focus benefit.' },
      { q: 'Can L-theanine and caffeine help with focus?', a: 'Studies on the combination generally point to improved attention and a calmer feel than caffeine alone. Individual results vary, and it’s not a treatment for any medical condition.' },
      { q: 'Is the L-theanine and caffeine combo safe?', a: 'For most healthy adults, both are widely consumed and well-tolerated. Because the combo contains caffeine, it isn’t for those who are pregnant, nursing, or sensitive to caffeine. Check with your doctor if you have a condition or take medication.' },
      { q: 'Will it still cause a crash?', a: 'A smoother comedown is one of the main reasons people use the pairing, especially in a sugar-free form. Keeping the dose moderate helps most.' },
      { q: 'What’s the best ratio of L-theanine to caffeine?', a: 'Most studies use a roughly balanced ratio (around 1:1 to 2:1 L-theanine to caffeine), but the ideal depends on your caffeine tolerance and goals.' },
    ],
  },
  {
    slug: 'zyn-alternatives',
    title: 'Nicotine-Free Zyn Alternatives: Comparing Pouch Formats',
    metaTitle: 'Nicotine-Free Zyn Alternatives: Pouch Format Comparison',
    metaDescription:
      'Compare MOTION and Zyn by pouch format and nicotine content. MOTION is a nicotine-free dietary supplement with 40mg caffeine per pouch.',
    excerpt:
      'A comparison of pouch format, nicotine content and label information. MOTION contains zero nicotine and 40mg of natural caffeine per pouch.',
    category: 'Buyer’s Guide',
    author: 'David Lee Saylor',
    datePublished: '2026-06-29',
    dateModified: '2026-12-01',
    keywords: [
      'Zyn alternatives', 'nicotine-free pouches', 'pouch format comparison',
      'MOTION pouches', 'nicotine content',
    ],
    related: ['best-nicotine-free-pouches', 'nicotine-free-nootropic-pouches-guide'],
    faqs: [
      { q: 'How are MOTION and Zyn alike?', a: 'Both use a pouch format placed between the lip and gum. Similar placement does not mean the same ingredients, effects or directions.' },
      { q: 'Does MOTION contain nicotine?', a: 'No. MOTION contains zero nicotine and zero tobacco. It is a dietary supplement in a pouch format and contains 40mg of natural caffeine per pouch.' },
      { q: 'Is MOTION intended to help with cravings or quitting nicotine?', a: 'No. MOTION is not intended to relieve nicotine cravings, manage withdrawal, or help people quit nicotine. It is not a smoking- or nicotine-cessation product.' },
      { q: 'Does the pouch format mean the products work the same way?', a: 'No. A shared format does not establish equivalent effects, absorption or onset. Compare each product’s ingredients, directions and warnings on its own label.' },
      { q: 'How do I use MOTION?', a: PRODUCT_USAGE },
    ],
  },
]

export function getArticle(slug: string): NewsArticle | undefined {
  return ARTICLES.find((a) => a.slug === slug)
}

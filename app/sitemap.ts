import { ATHLETES } from '@/lib/community'
import { athleteLandingPath } from '@/lib/athlete-landings'
import type { MetadataRoute } from 'next'
import { ARTICLES } from '@/lib/news'
import { SITE_URL } from '@/lib/site'

const BASE = SITE_URL

export default function sitemap(): MetadataRoute.Sitemap {
  const routes = ['', '/shop', '/athletes', '/win', '/science', '/faq', '/support', '/stores', '/affiliates', '/wholesale', '/capsules', '/swag', '/news', '/privacy-policy', '/terms-and-conditions']
  const pages: MetadataRoute.Sitemap = routes.map((path) => ({
    url: `${BASE}${path}`,
    changeFrequency: 'weekly',
    priority: path === '' ? 1 : 0.8,
  }))

  // News articles — each its own indexable URL, dated by dateModified for freshness.
  const articles: MetadataRoute.Sitemap = ARTICLES.map((a) => ({
    url: `${BASE}/news/${a.slug}`,
    lastModified: new Date(a.dateModified),
    changeFrequency: 'monthly',
    priority: a.pillar ? 0.8 : 0.7,
  }))

  const athletes: MetadataRoute.Sitemap = ATHLETES.filter(a => a.slug !== 'brendan-allen').map(a => ({ url: `${BASE}${athleteLandingPath(a.slug)}`, changeFrequency: 'monthly', priority: 0.7 }))
  return [...pages, ...athletes, ...articles]
}

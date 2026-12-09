import type { MetadataRoute } from 'next'
import { headers } from 'next/headers'
import { INDEXABLE, SITE_URL } from '@/lib/site'
export default async function robots(): Promise<MetadataRoute.Robots> {
  const host = (await headers()).get('host')?.split(':')[0]
  const index = INDEXABLE && (host === 'motionpouches.com' || host === 'www.motionpouches.com')
  return { rules: { userAgent: '*', ...(index ? { allow: '/', disallow: ['/api/', '/partners', '/partners-hq', '/giveaway-hq', '/account', '/entries'] } : { disallow: '/' }) }, sitemap: `${SITE_URL}/sitemap.xml`, host: SITE_URL }
}

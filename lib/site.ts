import type { Metadata } from 'next'

// A stable canonical origin; never publish localhost or an ephemeral deployment URL.
export const SITE_URL = 'https://motionpouches.com'
export const INDEXABLE = process.env.NODE_ENV === 'production' && process.env.NEXT_PUBLIC_ALLOW_INDEXING !== 'false' && process.env.VERCEL_ENV !== 'preview'
export function pageMetadata(path: string, input: Metadata): Metadata {
  const title = typeof input.title === 'string' ? input.title : 'MOTION | Always Forward'
  const description = input.description || 'Explore MOTION nicotine-free performance pouches in Blue Raspberry, Mint and Mango. Find your flavor and build your box.'
  return {
    ...input,
    description,
    alternates: { canonical: path, ...input.alternates },
    openGraph: { type: 'website', siteName: 'MOTION', locale: 'en_US', url: path, title, description, images: [{ url: '/opengraph-image', width: 1200, height: 630, alt: 'MOTION: Always Forward. Nicotine-free performance pouches.' }], ...input.openGraph },
    twitter: { card: 'summary_large_image', title, description, images: ['/opengraph-image'], ...input.twitter },
  }
}

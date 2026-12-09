import shortlinks from './bixgrow-shortlinks.json' with { type: 'json' }

// Map the actual exported public shortlinks, never an arbitrary external destination.
export function bixgrowReferralRedirect(url: URL): string | null {
  if (/^\/(?:r|api|_next|partners(?:-hq)?|account)(?:\/|$)/.test(url.pathname)) return null
  const shortCode = (shortlinks as Record<string, string>)[url.pathname.replace(/\/$/, '')]
  const raw = url.searchParams.get('bg_ref')
  const code = raw && /^[a-z\d]{10}$/i.test(raw) ? raw.toUpperCase() : shortCode
  if (!code) return null
  const dest = new URL(url)
  dest.searchParams.delete('bg_ref')
  // The previous /369 campaign no longer exists on this storefront.
  if (shortCode || dest.pathname === '/369') dest.pathname = '/'
  return `/r/${code}?${new URLSearchParams({ to: dest.pathname + dest.search })}`
}

'use client'
import { usePathname } from 'next/navigation'

// The partner portal (/partners, except the public apply page) and the admin panel (/partners-hq)
// run as their own apps: no storefront
// header, footer, cart or popups. Everything else on the site renders its chrome as usual.
export const isPortalPath = (p: string) =>
  ((p === '/partners' || p.startsWith('/partners/')) && p !== '/partners/apply') || p === '/partners-hq' || p.startsWith('/partners-hq/')

export default function SiteChrome({ children, hideOnPaths = [] }: { children: React.ReactNode; hideOnPaths?: readonly string[] }) {
  const path = usePathname()
  return isPortalPath(path) || hideOnPaths.includes(path) ? null : <>{children}</>
}

import type { Metadata } from 'next'
import '../partners/portal.css'
import './hq.css'

// MOTION Partner HQ — the affiliate program's admin panel. Private: not linked anywhere, noindex,
// and every page checks the signed-in admin.
export const metadata: Metadata = {
  title: { default: 'Partner HQ', template: '%s | Partner HQ' },
  robots: { index: false, follow: false },
}

export default function HqRootLayout({ children }: { children: React.ReactNode }) {
  return children
}

import type { Metadata, Viewport } from 'next'
import './portal.css'

// Everything under /partners is the partner app: it carries its own web app manifest so a
// signed-in partner can add it to their home screen. Unlisted + noindex until launch.
export const metadata: Metadata = {
  title: { default: 'MOTION Partner', template: '%s | MOTION Partner' },
  manifest: '/partners/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'MOTION Partner', statusBarStyle: 'black-translucent' },
  icons: { apple: '/partner-icon-192.png' },
  robots: { index: false, follow: false },
}

export const viewport: Viewport = {
  themeColor: '#06080e',
  viewportFit: 'cover',
}

export default function PartnersLayout({ children }: { children: React.ReactNode }) {
  return children
}

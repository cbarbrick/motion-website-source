import { ATHLETES } from '@/lib/community'
import { athleteLandingPath } from '@/lib/athlete-landings'
import type { Metadata } from 'next'
import { INDEXABLE, SITE_URL, pageMetadata } from '@/lib/site'
import localFont from 'next/font/local'
import './globals.css'
import './campaign.css'
import './editorial.css'
import './customer-help.css'
import './support.css'
import './storefront.css'
import './launch.css'
import './surfaces.css'
import './black-friday.css'
import Header from '@/components/Header'
import Footer from '@/components/Footer'
import Toast from '@/components/Toast'
import AnnounceBar from '@/components/AnnounceBar'
import RevealObserver from '@/components/RevealObserver'
import CartDrawer from '@/components/CartDrawer'
import SiteChrome from '@/components/SiteChrome'
import StorefrontContent from '@/components/StorefrontContent'
import CustomerHelp from '@/components/CustomerHelp'
import AliaPrivacy from '@/components/AliaPrivacy'
import CampaignAttribution from '@/components/CampaignAttribution'

const saira = localFont({ src: '../public/campaign/font-4.woff2', variable: '--font-display', weight: '700', display: 'swap' })
const bodyFont = localFont({ src: '../public/campaign/archivo-variable.woff2', variable: '--font-body', weight: '100 900', display: 'swap' })
const campaignDisplay = localFont({ src: '../public/campaign/archivo-black.woff2', variable: '--font-campaign-heading', weight: '400', display: 'swap' })

export const metadata: Metadata = {
  ...pageMetadata('/', { title: 'MOTION | Nicotine-Free Performance Pouches', description: 'Three flavors. One MOTION. Explore nicotine-free performance pouches with eight active ingredients and 40mg natural caffeine. Build your box.' }),
  metadataBase: new URL(SITE_URL),
  verification: { google: '94op-1A2Xu0MQNOY-D_g60yFn6JwLukJVPkANix0228' },
  robots: { index: INDEXABLE, follow: INDEXABLE },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className={`${saira.variable} ${bodyFont.variable} ${campaignDisplay.variable}`}>
      <body>
        <a className="skip-link" href="#main-content">Skip to content</a>
        {/* SiteChrome hides the storefront header/footer/popups inside the partner portal app. */}
        <SiteChrome hideOnPaths={[...ATHLETES.map(a => athleteLandingPath(a.slug)), '/motion-mafia', '/', '/shop', '/athletes']}><AnnounceBar /><Header /></SiteChrome>
        <StorefrontContent>{children}</StorefrontContent>
        <SiteChrome hideOnPaths={['/', '/shop', '/athletes', '/motion-mafia']}><Footer /></SiteChrome>
        <Toast />
        <SiteChrome><CartDrawer /></SiteChrome>
        <RevealObserver />
        <SiteChrome><CustomerHelp /></SiteChrome>
        <AliaPrivacy />
        <CampaignAttribution />
      </body>
    </html>
  )
}

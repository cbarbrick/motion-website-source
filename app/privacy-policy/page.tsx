import { pageMetadata } from '@/lib/site'
import LegalPage from '@/components/LegalPage'
import { CookieSettingsButton } from '@/components/PrivacyControls'
import policy from '@/lib/legal/privacy-policy.json'

export const metadata = pageMetadata('/privacy-policy', { title: 'Privacy Policy | MOTION', description: 'How MOTION collects, uses and protects information, including cookies, analytics, marketing preferences and your privacy choices.' })
export default function PrivacyPage() {
  return <LegalPage title="Privacy policy" intro="Your information, how it’s used, and the choices you control." html={policy.html}>
    <section id="cookies"><h2>Cookies and choices on this website</h2>
      <p>Our storefront is hosted by Vercel, and Shopify powers checkout and customer accounts. Essential cookies and browser storage support your cart, account security, referral attribution and saved preferences.</p>
      <p>Optional analytics (Vercel Web Analytics, Google Analytics and Microsoft Clarity, when configured) and marketing tools (Meta, Snapchat and Klaviyo, when configured) follow regional choices. For visitors located in the United States, these tools may operate unless you opt out. Elsewhere, or if your location cannot be determined, they wait for your permission. A saved choice always takes priority. The regional check uses a country-level signal from Vercel without storing your IP address or precise location. Rejecting optional cookies does not prevent shopping or requesting support. Our Google and Vercel Analytics page URLs exclude query strings. Account, entry-lookup, support and partner portal pages do not load optional tracking scripts.</p>
      <p>When analytics is allowed, Microsoft Clarity helps us understand clicks, scrolling and how visitors use the storefront through heatmaps and session recordings. Form inputs and the customer help panel are masked. We do not send customer names, email addresses or order details as analytics identifiers. Clarity uses cookies and other technologies to measure site activity. See <a href="https://privacy.microsoft.com/privacystatement">Microsoft’s privacy statement</a> for how Microsoft collects and uses this data.</p>
      <p>We remember accept-all choices for up to 180 days and choices that turn off an optional category for up to 400 days, unless you clear your cookies sooner. You can change them anytime using <CookieSettingsButton />. Turning a category off stops that optional tracking on this site and removes accessible first-party tracking cookies. A Global Privacy Control signal disables marketing tracking, even if you previously accepted it.</p>
      <p>To opt out of sale or sharing for targeted advertising on this storefront, open <CookieSettingsButton label="Your privacy choices" /> and turn Marketing off, or choose Reject cookies.</p>
      <p>Our Alia signup popup has separate consent settings. Regional website defaults do not count as an explicit opt-in to Alia. Alia treats a submitted popup form as consent for its own analytics. Signing up does not change your saved website cookie choices.</p>
      <p>Signing up for marketing emails or optional texts is a separate choice from accepting cookies. You can unsubscribe using the link in an email or reply STOP to a marketing text. Contact <a href="mailto:info@motionbrand.com">info@motionbrand.com</a> for help or to exercise privacy rights.</p>
      <p>Support forms and private entry summaries use the information you provide to answer your request. Shopify manages payment information during checkout. We use request limits and short-lived, hashed identifiers to help prevent form abuse.</p>
    </section>
  </LegalPage>
}

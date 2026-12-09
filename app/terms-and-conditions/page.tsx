import { pageMetadata } from '@/lib/site'
import LegalPage from '@/components/LegalPage'
import policy from '@/lib/legal/terms-of-service.json'

export const metadata = pageMetadata('/terms-and-conditions', { title: 'Terms & Conditions | MOTION', description: 'MOTION terms covering website use, product orders, pricing, delivery and customer responsibilities. Giveaway promotions follow the Official Rules.' })
export default function TermsPage() {
  return <LegalPage title="Terms & conditions" intro="Terms for using the MOTION website and shopping with us. Last updated October 19, 2026." html={policy.html}>
    <section><h2>Giveaway promotions</h2><p>The Lamborghini Urus giveaway is governed by its separate <a href="/win/rules">Official Rules</a>, including eligibility, entry methods, deadlines and prize details. No purchase necessary. A purchase will not improve your chances of winning.</p></section>
  </LegalPage>
}

import { STANDARD_TERMS, STANDARD_VERSION } from '@/lib/standard-affiliate-terms'
import '../affiliate.css'
export const metadata = { title: 'Standard affiliate agreement | MOTION' }
export default function AffiliateTerms() {
  return <article className="am-document"><a href="/affiliates#apply">Back to signup</a><h1>Know the terms.</h1><p>Version {STANDARD_VERSION}. Automatic enrollment, 15% of eligible Net Sales, no minimum payout. Read and save or print this agreement before signing. Your signed copy will be available in your account.</p><pre>{STANDARD_TERMS}</pre><p>Existing separately signed athlete agreements and migrated account terms remain separate.</p><a href="/affiliates#apply">Continue to signup</a></article>
}

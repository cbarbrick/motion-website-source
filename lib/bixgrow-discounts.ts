import 'server-only'
import { createHmac } from 'node:crypto'
import { adminGraphQL } from './shopify-admin'
import { ensureAffiliateSchema, getAffiliateByCode, sql } from './affiliate-db'
import { verifyReferralProof } from './contract-referral'

const ANTI_LEAK_PROGRAMS = new Set(['MOTION Affialtes Tier 3', 'Motion Affiliates Tier 2', 'MOTION Affiliates Tier 1', 'MOTION Referral Partners Tier 3'])
export const BIXGROW_COUPON_CREATE = `mutation CreateMigratedAffiliateCoupon($input: DiscountCodeBasicInput!) {
  discountCodeBasicCreate(basicCodeDiscount: $input) { codeDiscountNode { id } userErrors { field message } }
}`
const COUPON_LOOKUP = `query MigratedAffiliateCoupon($code: String!) { codeDiscountNodeByCode(code: $code) { id } }`

export function bixgrowCouponInput(code: string, expiresAt: string) {
  if (!/^MOTION5-[A-F0-9]{24}$/.test(code) || !Number.isFinite(Date.parse(expiresAt))) throw new Error('Invalid affiliate coupon.')
  return { title: 'MOTION affiliate savings', code, startsAt: new Date().toISOString(), endsAt: expiresAt,
    context: { all: 'ALL' }, customerGets: { value: { percentage: 0.05 }, items: { all: true }, appliesOnOneTimePurchase: true, appliesOnSubscription: false },
    usageLimit: 1, appliesOncePerCustomer: true,
    combinesWith: { orderDiscounts: false, productDiscounts: false, shippingDiscounts: false } }
}

// One unguessable, single-use code per signed referral/cart. The cart's secret key
// is never stored. Retry after an uncertain Shopify response uses the same code.
export async function getBixgrowCoupon(input: { code: string; proof: string; cartId: string }, beforeCreate: () => Promise<void>) {
  if (!verifyReferralProof(input.proof, input.code, new Date().toISOString())) return null
  const affiliate = await getAffiliateByCode(input.code)
  if (!affiliate || affiliate.status !== 'approved' || affiliate.program_version !== 'bixgrow_v1') return null
  if (affiliate.source_program === 'GOLD TIER') return 'DANO'
  if (!ANTI_LEAK_PROGRAMS.has(String(affiliate.source_program))) return null
  if (!sql) throw new Error('Affiliate database unavailable.')
  const secret = process.env.AFFILIATE_SESSION_SECRET
  if (!secret) throw new Error('Affiliate signing key unavailable.')
  const code = 'MOTION5-' + createHmac('sha256', secret).update(`${affiliate.id}:${input.cartId}:${input.proof}`).digest('hex').slice(0, 24).toUpperCase()
  const expiresAt = new Date(Number(input.proof.split('.')[1]) + 30 * 86400000).toISOString()
  await ensureAffiliateSchema()
  const existing = await sql`SELECT code FROM affiliate_code_aliases WHERE code = ${code} AND affiliate_id = ${String(affiliate.id)}`
  if (existing.length) return code
  await beforeCreate()
  let found = await adminGraphQL<{ codeDiscountNodeByCode: { id: string } | null }>(COUPON_LOOKUP, { code })
  if (!found.codeDiscountNodeByCode) {
    const result = await adminGraphQL<{ discountCodeBasicCreate: { codeDiscountNode: { id: string } | null; userErrors: { message: string }[] } }>(BIXGROW_COUPON_CREATE, { input: bixgrowCouponInput(code, expiresAt) })
    if (!result.discountCodeBasicCreate.codeDiscountNode) {
      // Concurrent requests may create the identical code first. Recover only
      // after Shopify confirms that exact deterministic code exists.
      found = await adminGraphQL(COUPON_LOOKUP, { code })
      if (!found.codeDiscountNodeByCode) throw new Error('Unable to prepare affiliate savings.')
    }
  }
  await sql`INSERT INTO affiliate_code_aliases (code, affiliate_id, source) VALUES (${code}, ${String(affiliate.id)}, 'MOTION migrated single-use coupon') ON CONFLICT (code) DO NOTHING`
  return code
}

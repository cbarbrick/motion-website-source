import { createHash } from 'node:crypto'
import { FormError, formResponse, limitForm, readForm } from '@/lib/form-security'
import { getBixgrowCoupon } from '@/lib/bixgrow-discounts'
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export async function POST(req: Request) {
  try {
    const body = await readForm(req)
    const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : ''
    const proof = typeof body.proof === 'string' ? body.proof : ''
    const cartId = typeof body.cartId === 'string' ? body.cartId : ''
    if (!/^[A-Z0-9][A-Z0-9_-]{1,39}$/.test(code) || proof.length > 200 || cartId.length > 500 || !/^gid:\/\/shopify\/Cart\/[A-Za-z0-9_-]+\?key=[A-Za-z0-9_-]+$/.test(cartId)) throw new FormError('Invalid referral cart.')
    const coupon = await getBixgrowCoupon({ code, proof, cartId }, () => limitForm(req, createHash('sha256').update(cartId).digest('hex'), 'affiliate-customer-discount'))
    return Response.json({ code: coupon }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) { return formResponse(error) }
}

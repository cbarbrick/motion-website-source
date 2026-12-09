import 'server-only'
// ── Shopify Admin API — affiliate discount codes (Phase 2) ──
// App "MOTION Affiliate Codes" (Dev Dashboard, discount/product access and customer access,
// installed on the MOTION store). The new Dev-Dashboard model does NOT hand out a static Admin
// token — instead we exchange the app's Client ID + secret for a SHORT-LIVED token (~24h) via the
// client_credentials grant, cache it in memory, and refresh when it's near expiry.
//
// Server-only: this module reads SHOPIFY_ADMIN_CLIENT_SECRET — never import it into client code.
// Discount helpers stay here; checkout no longer creates or checks customer profiles.

const DOMAIN = process.env.NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN || 'xj6z14-1c.myshopify.com'
const CLIENT_ID = process.env.SHOPIFY_ADMIN_CLIENT_ID
const CLIENT_SECRET = process.env.SHOPIFY_ADMIN_CLIENT_SECRET
const API_VERSION = process.env.SHOPIFY_ADMIN_API_VERSION || '2026-10'

export const shopifyAdminReady = () => !!(CLIENT_ID && CLIENT_SECRET)

// ── token cache ──────────────────────────────────────────────────────────────
let cachedToken: string | null = null
let cachedExpiry = 0 // epoch ms when the cached token should be considered stale

async function mintToken(): Promise<string> {
  if (!CLIENT_ID || !CLIENT_SECRET) {
    throw new Error('Shopify Admin not configured (SHOPIFY_ADMIN_CLIENT_ID / _SECRET missing)')
  }
  const res = await fetch(`https://${DOMAIN}/admin/oauth/access_token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
      grant_type: 'client_credentials',
    }),
  })
  const json = (await res.json()) as { access_token?: string; expires_in?: number; error?: string }
  if (!res.ok || !json.access_token) {
    throw new Error(`Shopify token exchange failed (${res.status}): ${json.error || 'no token'}`)
  }
  cachedToken = json.access_token
  // Refresh 5 minutes before the real expiry so an in-flight call never uses a dead token.
  cachedExpiry = Date.now() + Math.max(0, (json.expires_in || 86399) - 300) * 1000
  return cachedToken
}

export async function getAdminToken(): Promise<string> {
  if (cachedToken && Date.now() < cachedExpiry) return cachedToken
  return mintToken()
}

// ── GraphQL helper (retries once on an auth failure with a fresh token) ────────
export async function adminGraphQL<T = unknown>(
  query: string,
  variables?: Record<string, unknown>,
): Promise<T> {
  const run = async (token: string) => {
    const res = await fetch(`https://${DOMAIN}/admin/api/${API_VERSION}/graphql.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': token },
      body: JSON.stringify({ query, variables }),
    })
    return res
  }

  let token = await getAdminToken()
  let res = await run(token)
  if (res.status === 401 || res.status === 403) {
    cachedToken = null // force a refresh and retry once
    token = await mintToken()
    res = await run(token)
  }
  const body = (await res.json()) as { data?: T; errors?: { message: string }[] }
  if (!res.ok) throw new Error(`Shopify Admin ${res.status}`)
  if (body.errors?.length) throw new Error(body.errors.map(e => e.message).join('; '))
  return body.data as T
}

// ── affiliate discount code ────────────────────────────────────────────────────
// Per the Jules spec: a personal code per affiliate (JULES, FRED…), percentage off, once per
// customer, new-customers-only enforced by our commission engine (Shopify has no native "new
// customer" filter). Code is an ORDER-level discount so it coexists with the MIXBOX product
// discounts the build-a-box applies (two product discounts can't stack; an order + a product one
// can when both allow it). Combination with other order discounts (e.g. STEVE) stays OFF so the
// affiliate code never stacks on top of a promo.
export interface AffiliateCodeInput {
  code: string
  percentage: number // whole percent, e.g. 15 -> 15% off
  oncePerCustomer?: boolean // default true
  title?: string // admin-facing title; defaults to "Affiliate <CODE>"
}

export interface AffiliateCodeResult {
  discountId: string // gid://shopify/DiscountCodeNode/...
  codeId: string | null // gid://shopify/DiscountRedeemCode/... (the code row)
  code: string
}

const DISCOUNT_CODE_BASIC_CREATE = `
  mutation CreateAffiliateCode($basic: DiscountCodeBasicInput!) {
    discountCodeBasicCreate(basicCodeDiscount: $basic) {
      codeDiscountNode {
        id
        codeDiscount {
          ... on DiscountCodeBasic {
            title
            codes(first: 1) { nodes { id code } }
          }
        }
      }
      userErrors { field code message }
    }
  }
`

export async function createAffiliateDiscountCode(input: AffiliateCodeInput): Promise<AffiliateCodeResult> {
  const code = input.code.trim().toUpperCase()
  const pct = input.percentage / 100 // Shopify wants a 0–1 fraction
  const basic = {
    title: input.title || `Affiliate ${code}`,
    code,
    startsAt: new Date().toISOString(),
    customerSelection: { all: true },
    customerGets: {
      value: { percentage: pct },
      items: { all: true },
    },
    appliesOncePerCustomer: input.oncePerCustomer ?? true,
    // Order-level code; does not stack with other order discounts/promos, but coexists with the
    // product-level MIXBOX volume discounts on subscriptions.
    combinesWith: { orderDiscounts: false, productDiscounts: true, shippingDiscounts: true },
  }

  const data = await adminGraphQL<{
    discountCodeBasicCreate: {
      codeDiscountNode: {
        id: string
        codeDiscount: { codes?: { nodes: { id: string; code: string }[] } }
      } | null
      userErrors: { field: string[]; code: string; message: string }[]
    }
  }>(DISCOUNT_CODE_BASIC_CREATE, { basic })

  const r = data.discountCodeBasicCreate
  if (r.userErrors?.length) {
    throw new Error(`discountCodeBasicCreate: ${r.userErrors.map(e => e.message).join('; ')}`)
  }
  if (!r.codeDiscountNode) throw new Error('discountCodeBasicCreate returned no node')

  return {
    discountId: r.codeDiscountNode.id,
    codeId: r.codeDiscountNode.codeDiscount?.codes?.nodes?.[0]?.id ?? null,
    code,
  }
}

// Delete a discount by its DiscountCodeNode id (used to clean up test codes / removed affiliates).
const DISCOUNT_CODE_DELETE = `
  mutation DeleteAffiliateCode($id: ID!) {
    discountCodeDelete(id: $id) {
      deletedCodeDiscountId
      userErrors { field code message }
    }
  }
`

export async function deleteDiscount(discountId: string): Promise<void> {
  const data = await adminGraphQL<{
    discountCodeDelete: { deletedCodeDiscountId: string | null; userErrors: { message: string }[] }
  }>(DISCOUNT_CODE_DELETE, { id: discountId })
  const errs = data.discountCodeDelete.userErrors
  if (errs?.length) throw new Error(`discountCodeDelete: ${errs.map(e => e.message).join('; ')}`)
}

// ── partner-price ("stash") code ───────────────────────────────────────────────
// A partner's private code for buying their own product in the portal shop: a fixed amount off
// EACH can of the pouch product, bringing it down to the partner price. Reusable (they reorder
// monthly), never combines with other product/order discounts.
export async function getProductGid(handle: string): Promise<string | null> {
  const data = await adminGraphQL<{ products: { nodes: { id: string; handle: string }[] } }>(
    `query ProductByHandle($q: String!) { products(first: 1, query: $q) { nodes { id handle } } }`,
    { q: `handle:${handle}` },
  )
  return data.products.nodes.find((n) => n.handle === handle)?.id ?? null
}

export async function createPartnerStashCode(input: {
  code: string
  amountOffPerCan: number // dollars off each can
  productId: string // gid://shopify/Product/...
}): Promise<AffiliateCodeResult> {
  const code = input.code.trim().toUpperCase()
  const basic = {
    title: `Partner price ${code}`,
    code,
    startsAt: new Date().toISOString(),
    customerSelection: { all: true },
    customerGets: {
      value: { discountAmount: { amount: input.amountOffPerCan.toFixed(2), appliesOnEachItem: true } },
      items: { products: { productsToAdd: [input.productId] } },
    },
    appliesOncePerCustomer: false,
    combinesWith: { orderDiscounts: false, productDiscounts: false, shippingDiscounts: true },
  }
  const data = await adminGraphQL<{
    discountCodeBasicCreate: {
      codeDiscountNode: { id: string; codeDiscount: { codes?: { nodes: { id: string; code: string }[] } } } | null
      userErrors: { message: string }[]
    }
  }>(DISCOUNT_CODE_BASIC_CREATE, { basic })
  const r = data.discountCodeBasicCreate
  if (r.userErrors?.length) throw new Error(`discountCodeBasicCreate: ${r.userErrors.map((e) => e.message).join('; ')}`)
  if (!r.codeDiscountNode) throw new Error('discountCodeBasicCreate returned no node')
  return { discountId: r.codeDiscountNode.id, codeId: r.codeDiscountNode.codeDiscount?.codes?.nodes?.[0]?.id ?? null, code }
}

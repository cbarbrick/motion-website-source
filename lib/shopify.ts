import type { Product, Cart, CartLine, CollectionProduct, SellingPlan } from './types'
import { CAPSULE_PRODUCT_HANDLE, MERCH_COLLECTION_HANDLE, STICKER_COLLECTION_HANDLE, type GiveawayCatalog } from './giveaway-products'
import { isRetiredMerch } from './retired-merch'
import { getRefCode, getReferralProof, referralAttributes, REF_ATTR, REF_SOURCE_ATTR, isBrendanCart, isBrendanPage } from './referral-code'
import { blackFridayCartCodes, blackFridayPlanUpdates } from './black-friday-offer'
import { affiliateCustomerDiscount } from './affiliate-customer-discount'
import { checkoutSavingsUpdates, cartPriceSignature } from './cart-savings'

const domain = process.env.NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN
// Public Storefront tokens are optional for products, selling plans, and carts.
// Never put an Admin API token or a private Storefront token in this variable.
const token = process.env.NEXT_PUBLIC_SHOPIFY_STOREFRONT_ACCESS_TOKEN
const API_VERSION = '2026-10'

async function shopifyFetch<T>(query: string, variables?: Record<string, unknown>, keepalive = false): Promise<T> {
  if (!domain) throw new Error('The Shopify store is not connected yet.')
  const res = await fetch(`https://${domain}/api/${API_VERSION}/graphql.json`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { 'X-Shopify-Storefront-Access-Token': token } : {}),
    },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(12_000),
    ...(keepalive ? { keepalive: true } : {}),
    // Inventory is purchase state. A stale product response can incorrectly block a
    // preorder or offer a limited item after it sells out. Always ask Shopify.
    cache: 'no-store',
  })
  if (!res.ok) throw new Error(`Shopify ${res.status}`)
  const { data, errors } = await res.json()
  if (errors?.length) throw new Error(errors[0].message)
  return data as T
}

export class StockUnavailableError extends Error {
  readonly variantIds: string[]
  constructor(variantIds: string[]) {
    super('An item in your selection is sold out. Choose another option or remove it from your cart.')
    this.name = 'StockUnavailableError'
    this.variantIds = variantIds
  }
}

export const AVAILABILITY_EVENT = 'motion:availability'
const latestAvailabilityRequest = new Map<string, number>()
let availabilityRequest = 0

/** Shopify accounts for tracked stock, continue-selling/preorders and untracked items.
 * Never infer sold-out from a zero/null quantity or a product's preorder label. */
export async function getVariantAvailability(variantIds: string[]): Promise<Record<string, boolean>> {
  const ids = [...new Set(variantIds)]
  if (!ids.length) return {}
  const request = typeof window !== 'undefined' ? ++availabilityRequest : 0
  if (request) for (const id of ids) latestAvailabilityRequest.set(id, request)
  const data = await shopifyFetch<{ nodes: ({ id: string; availableForSale: boolean } | null)[] }>(`
    query VariantAvailability($ids: [ID!]!) {
      nodes(ids: $ids) { ... on ProductVariant { id availableForSale } }
    }
  `, { ids })
  const rows: Record<string, boolean> = {}
  for (const node of data.nodes ?? []) {
    if (node && typeof node.availableForSale === 'boolean') rows[node.id] = node.availableForSale
  }
  // Missing data is not evidence of sold-out inventory. Do not submit a purchase
  // until it can be checked, and keep the last known display state on read failures.
  if (ids.some(id => typeof rows[id] !== 'boolean')) throw new Error('We couldn’t confirm availability. Please try again.')
  if (typeof window !== 'undefined') {
    const current = Object.fromEntries(ids.filter(id => latestAvailabilityRequest.get(id) === request).map(id => [id, rows[id]]))
    window.dispatchEvent(new CustomEvent(AVAILABILITY_EVENT, { detail: current }))
  }
  return rows
}

async function checkStock(variantIds: string[]): Promise<void> {
  const rows = await getVariantAvailability(variantIds)
  const unavailable = Object.keys(rows).filter(id => !rows[id])
  if (unavailable.length) throw new StockUnavailableError(unavailable)
}

const PRODUCT_QUERY = `
  query ProductByHandle($handle: String!) {
    product(handle: $handle) {
      id title handle description
      images(first: 6) { nodes { url altText width height } }
      variants(first: 20) {
        nodes {
          id title availableForSale requiresShipping
          price { amount currencyCode }
          compareAtPrice { amount currencyCode }
          selectedOptions { name value }
          sellingPlanAllocations(first: 10) {
            nodes {
              sellingPlan { id name recurringDeliveries options { name value } }
              priceAdjustments {
                price { amount currencyCode }
                compareAtPrice { amount currencyCode }
              }
            }
          }
        }
      }
      sellingPlanGroups(first: 5) {
        nodes {
          name
          sellingPlans(first: 10) {
            nodes {
              id name
              priceAdjustments {
                adjustmentValue {
                  ... on SellingPlanPercentagePriceAdjustment { adjustmentPercentage }
                  ... on SellingPlanFixedAmountPriceAdjustment { adjustmentAmount { amount currencyCode } }
                  ... on SellingPlanFixedPriceAdjustment { price { amount currencyCode } }
                }
              }
            }
          }
        }
      }
    }
  }
`

const CART_FRAGMENT = `
  fragment CartFields on Cart {
    id
    checkoutUrl
    totalQuantity
    attributes { key value }
    discountCodes { code applicable }
    cost {
      subtotalAmount { amount currencyCode }
      totalAmount { amount currencyCode }
    }
    lines(first: 250) {
      nodes {
        id
        quantity
        attributes { key value }
        cost { subtotalAmount { amount currencyCode } totalAmount { amount currencyCode } }
        discountAllocations { discountedAmount { amount currencyCode } ... on CartAutomaticDiscountAllocation { title } }
        merchandise {
          ... on ProductVariant {
            id
            availableForSale
            requiresShipping
            title
            image { url altText }
            price { amount currencyCode }
            compareAtPrice { amount currencyCode }
            product { id title handle isGiftCard collections(first: 20) { nodes { handle } } }
            selectedOptions { name value }
          }
        }
        sellingPlanAllocation {
          sellingPlan { id name }
          priceAdjustments { price { amount currencyCode } }
        }
      }
    }
  }
`

const CART_QUERY = `
  ${CART_FRAGMENT}
  query Cart($cartId: ID!) {
    cart(id: $cartId) { ...CartFields }
  }
`

const CART_CREATE_MUTATION = `
  ${CART_FRAGMENT}
  mutation CartCreate($lines: [CartLineInput!]!, $attributes: [AttributeInput!]) {
    cartCreate(input: { lines: $lines, attributes: $attributes }) {
      cart { ...CartFields }
      userErrors { field message }
    }
  }
`

const CART_LINES_ADD_MUTATION = `
  ${CART_FRAGMENT}
  mutation CartLinesAdd($cartId: ID!, $lines: [CartLineInput!]!) {
    cartLinesAdd(cartId: $cartId, lines: $lines) {
      cart { ...CartFields }
      userErrors { field message }
    }
  }
`

const CART_LINES_UPDATE_MUTATION = `
  ${CART_FRAGMENT}
  mutation CartLinesUpdate($cartId: ID!, $lines: [CartLineUpdateInput!]!) {
    cartLinesUpdate(cartId: $cartId, lines: $lines) {
      cart { ...CartFields }
      userErrors { field message }
    }
  }
`

const CART_LINES_REMOVE_MUTATION = `
  ${CART_FRAGMENT}
  mutation CartLinesRemove($cartId: ID!, $lineIds: [ID!]!) {
    cartLinesRemove(cartId: $cartId, lineIds: $lineIds) {
      cart { ...CartFields }
      userErrors { field message }
    }
  }
`

const CART_DISCOUNT_CODES_UPDATE_MUTATION = `
  ${CART_FRAGMENT}
  mutation CartDiscountCodesUpdate($cartId: ID!, $discountCodes: [String!]!) {
    cartDiscountCodesUpdate(cartId: $cartId, discountCodes: $discountCodes) {
      cart { ...CartFields }
      userErrors { field message }
    }
  }
`

export async function getProduct(handle: string): Promise<Product | null> {
  if (!domain || isRetiredMerch(handle)) return null
  try {
    const data = await shopifyFetch<{ product: Product }>(PRODUCT_QUERY, { handle })
    return data.product
  } catch {
    return null
  }
}

// The product may carry multiple selling plans (the standard subscription + a shared "Influencer 15%"
// plan). The main site must use the STANDARD plan and never the influencer one, regardless of the
// order Shopify returns them — so select explicitly by name instead of taking nodes[0].
const INFLUENCER_PLAN = 'influencer'

export function mainSellingPlan(product: Product | null | undefined): SellingPlan | null {
  const plans = product?.sellingPlanGroups.nodes.flatMap((g) => g.sellingPlans.nodes) ?? []
  return plans.find((p) => !p.name.toLowerCase().includes(INFLUENCER_PLAN)) ?? plans[0] ?? null
}

export function influencerSellingPlan(product: Product | null | undefined): SellingPlan | null {
  const plans = product?.sellingPlanGroups.nodes.flatMap((g) => g.sellingPlans.nodes) ?? []
  return plans.find((p) => p.name.toLowerCase().includes(INFLUENCER_PLAN)) ?? null
}

const COLLECTION_QUERY = `
  query Collection($handle: String!, $first: Int!) {
    collection(handle: $handle) {
      products(first: $first) {
        nodes {
          id title handle availableForSale isGiftCard productType ${token ? 'tags' : ''}
          featuredImage { url altText width height }
          priceRange {
            minVariantPrice { amount currencyCode }
            maxVariantPrice { amount currencyCode }
          }
        }
      }
    }
  }
`

// Grid data for a Shopify collection (e.g. the "merch" collection). Returns [] if the collection
// doesn't exist yet or isn't published to the Storefront channel — the page renders its empty state.
export async function getCollectionProducts(handle: string, first = 24): Promise<CollectionProduct[]> {
  try {
    const data = await shopifyFetch<{ collection: { products: { nodes: CollectionProduct[] } } | null }>(
      COLLECTION_QUERY,
      { handle, first },
    )
    return (data.collection?.products.nodes ?? []).filter(product => !isRetiredMerch(product.handle))
  } catch {
    return []
  }
}

/** Original stickers live in their own collection. Keep one catalog for cards and cart estimates. */
export async function getMerchProducts(first = 100): Promise<CollectionProduct[]> {
  const collections = await Promise.all([
    getCollectionProducts(MERCH_COLLECTION_HANDLE, first),
    getCollectionProducts(STICKER_COLLECTION_HANDLE, first),
  ])
  return [...new Map(collections.flat().map(product => [product.id, product])).values()]
}

/** Strict catalog lookup for paid orders: a lookup failure must retry, not award zero entries. */
export async function getGiveawayCatalog(): Promise<GiveawayCatalog> {
  const merchProductIds: string[] = []
  let capsuleProductId = ''
  for (const collectionHandle of new Set([MERCH_COLLECTION_HANDLE, STICKER_COLLECTION_HANDLE])) {
    let cursor: string | null = null
    do {
      const data: {
        product: { id: string } | null
        collection: { products: { nodes: { id: string; isGiftCard: boolean }[]; pageInfo: { hasNextPage: boolean; endCursor: string | null } } } | null
      } = await shopifyFetch(`query GiveawayCatalog($capsules: String!, $merch: String!, $after: String) {
        product(handle: $capsules) { id }
        collection(handle: $merch) { products(first: 100, after: $after) {
          nodes { id isGiftCard } pageInfo { hasNextPage endCursor }
        } }
      }`, { capsules: CAPSULE_PRODUCT_HANDLE, merch: collectionHandle, after: cursor })
      if (!data.product || !data.collection) throw new Error('Giveaway product catalog is unavailable')
      capsuleProductId = data.product.id
      const products = data.collection.products
      merchProductIds.push(...products.nodes.filter(product => !product.isGiftCard).map(product => product.id))
      if (products.pageInfo.hasNextPage && (!products.pageInfo.endCursor || products.pageInfo.endCursor === cursor))
        throw new Error('Giveaway product catalog pagination is incomplete')
      cursor = products.pageInfo.hasNextPage ? products.pageInfo.endCursor : null
    } while (cursor)
  }
  return { capsuleProductId, merchProductIds: [...new Set(merchProductIds)] }
}

type ShopifyCart = Cart & { buyerIdentity?: { email: string | null } }

/** Never pass checkout contact information to analytics or browser storage. */
function publicCart(cart: ShopifyCart): Cart {
  const { buyerIdentity, ...safeCart } = cart
  void buyerIdentity
  return safeCart
}

type CartMutationResult = { cart: ShopifyCart | null; userErrors: { field?: string[] | null; message: string }[] }

function checkedCart(result: CartMutationResult): Cart {
  if (result.userErrors?.length) throw new Error(result.userErrors.map(error => error.message).join(' '))
  if (!result.cart?.id || !result.cart.checkoutUrl) throw new Error('Checkout is unavailable. Please try again.')
  return publicCart(result.cart)
}

export async function createCart(lines: CartLine[]): Promise<Cart> {
  await checkStock(lines.filter(line => line.quantity > 0).map(line => line.merchandiseId))
  const code = getRefCode()
  const data = await shopifyFetch<{ cartCreate: CartMutationResult }>(
    CART_CREATE_MUTATION,
    { lines, ...(code ? { attributes: referralAttributes(code) } : {}) }
  )
  const cart = checkedCart(data.cartCreate)
  if (code && (cart.attributes?.find(attribute => attribute.key === REF_ATTR)?.value !== code || (code === 'ALLIN' && !isBrendanCart(cart.attributes))))
    throw new Error('Your referral could not be confirmed. Please try again.')
  return synchronizeBlackFriday(cart)
}

export async function addToCart(cartId: string, lines: CartLine[]): Promise<Cart> {
  await checkStock(lines.filter(line => line.quantity > 0).map(line => line.merchandiseId))
  // Confirm attribution before adding items so a failed tag cannot cause a duplicate add on retry.
  if (getRefCode() && await ensureCartReferral(cartId) === null) return createCart(lines)
  const data = await shopifyFetch<{ cartLinesAdd: CartMutationResult }>(
    CART_LINES_ADD_MUTATION,
    { cartId, lines }
  )
  const result = data.cartLinesAdd
  // Only replace a cart after Shopify explicitly rejects its ID AND confirms it no longer
  // exists. Never retry an uncertain mutation or discard a bag because of a network error.
  if (!result.cart && result.userErrors?.some(error => error.field?.includes('cartId'))) {
    if (await getCart(cartId) === null) return createCart(lines)
  }
  return synchronizeBlackFriday(checkedCart(result))
}

/** Add-ons preserve the original cart; an expired cart must be reviewed before continuing. */
export async function addToExistingCart(cartId: string, lines: CartLine[]): Promise<Cart> {
  await checkStock(lines.filter(line => line.quantity > 0).map(line => line.merchandiseId))
  const data = await shopifyFetch<{ cartLinesAdd: CartMutationResult }>(CART_LINES_ADD_MUTATION, { cartId, lines })
  return synchronizeBlackFriday(checkedCart(data.cartLinesAdd))
}

export async function getCart(cartId: string): Promise<Cart | null> {
  const data = await shopifyFetch<{ cart: Cart | null }>(CART_QUERY, { cartId })
  return data.cart ? synchronizeBlackFriday(publicCart(data.cart)) : null
}

export async function updateCartLine(
  cartId: string,
  lineId: string,
  quantity: number
): Promise<Cart> {
  if (quantity > 0) {
    const current = await shopifyFetch<{ cart: Cart | null }>(CART_QUERY, { cartId })
    const line = current.cart?.lines.nodes.find(item => item.id === lineId)
    if (!line) throw new Error('Your cart has changed. Refresh your cart before continuing.')
    await checkStock([line.merchandise.id])
  }
  const data = await shopifyFetch<{ cartLinesUpdate: CartMutationResult }>(
    CART_LINES_UPDATE_MUTATION,
    { cartId, lines: [{ id: lineId, quantity }] }
  )
  return synchronizeBlackFriday(checkedCart(data.cartLinesUpdate))
}

/** Update purchase modes in one request without recreating the cart or clearing line properties. */
export async function updateCartPurchaseModes(cartId: string, lines: { id: string; merchandiseId: string; quantity: number; sellingPlanId: string }[]): Promise<Cart> {
  await checkStock(lines.filter(line => line.quantity > 0).map(line => line.merchandiseId))
  const data = await shopifyFetch<{ cartLinesUpdate: CartMutationResult }>(CART_LINES_UPDATE_MUTATION, { cartId, lines })
  return synchronizeBlackFriday(checkedCart(data.cartLinesUpdate))
}

export async function removeCartLine(cartId: string, lineId: string): Promise<Cart> {
  return removeCartLines(cartId, [lineId])
}

export async function removeCartLines(cartId: string, lineIds: string[]): Promise<Cart> {
  const data = await shopifyFetch<{ cartLinesRemove: CartMutationResult }>(
    CART_LINES_REMOVE_MUTATION,
    { cartId, lineIds }
  )
  return synchronizeBlackFriday(checkedCart(data.cartLinesRemove))
}

export async function applyDiscountCodes(cartId: string, codes: string[]): Promise<Cart> {
  const current = await shopifyFetch<{ cart: Cart | null }>(CART_QUERY, { cartId })
  if (!current.cart) throw new Error('Your cart is unavailable. Please refresh.')
  return synchronizeBlackFriday(publicCart(current.cart), codes, true)
}

async function synchronizeBlackFriday(cart: Cart, requested = cart.discountCodes.map(item => item.code), explicit = false): Promise<Cart> {
  try {
  // A checkout recap is a snapshot. Clear it on every storefront refresh/edit;
  // a fresh, verified recap is attached only at the next checkout handoff.
  const staleRecap = checkoutSavingsUpdates(cart, false)
  if (staleRecap.length) {
    const updated = await shopifyFetch<{ cartLinesUpdate: CartMutationResult }>(CART_LINES_UPDATE_MUTATION, { cartId: cart.id, lines: staleRecap })
    cart = checkedCart(updated.cartLinesUpdate)
  }
  const lines = blackFridayPlanUpdates(cart)
  if (lines.length) {
    const updated = await shopifyFetch<{ cartLinesUpdate: CartMutationResult }>(CART_LINES_UPDATE_MUTATION, { cartId: cart.id, lines })
    cart = checkedCart(updated.cartLinesUpdate)
  }
  const affiliateCode = await affiliateCustomerDiscount(cart)
  const codes = blackFridayCartCodes(cart, [...new Set([...requested.filter(code => !/^MOTION5-[A-F0-9]{24}$/.test(code)), ...(affiliateCode ? [affiliateCode] : [])])])
  const previous = cart.discountCodes.map(item => item.code.toUpperCase()).sort()
  if (JSON.stringify(previous) === JSON.stringify(codes.map(code => code.toUpperCase()).sort())) return cart
  const data = await shopifyFetch<{ cartDiscountCodesUpdate: CartMutationResult }>(
    CART_DISCOUNT_CODES_UPDATE_MUTATION,
    { cartId: cart.id, discountCodes: codes }
  )
  return checkedCart(data.cartDiscountCodesUpdate)
  } catch (error) {
    if (explicit) throw error
    // The merchandise mutation already succeeded. Preserve that cart so a retry
    // refreshes its offers without adding the same cans a second time.
    return { ...cart, promotionError: 'We couldn’t confirm your offers. Refresh your cart to retry before checkout.' }
  }
}

/** Native checkout displays public line attributes on all supported Shopify plans. */
export async function prepareCartCheckout(cart: Cart): Promise<Cart> {
  await checkStock(cart.lines.nodes.filter(line => line.quantity > 0).map(line => line.merchandise.id))
  if (cart.promotionError) throw new Error(cart.promotionError)
  const lines = checkoutSavingsUpdates(cart)
  if (!lines.length) return cart
  const data = await shopifyFetch<{ cartLinesUpdate: CartMutationResult }>(CART_LINES_UPDATE_MUTATION, { cartId: cart.id, lines })
  const next = checkedCart(data.cartLinesUpdate)
  if (cartPriceSignature(next) !== cartPriceSignature(cart) || checkoutSavingsUpdates(next).length)
    throw new Error('Your prices changed while preparing checkout. Refresh your cart to review the latest total.')
  return next
}

const CART_ATTRIBUTES_UPDATE_MUTATION = `
  ${CART_FRAGMENT}
  mutation CartAttributesUpdate($cartId: ID!, $attributes: [AttributeInput!]!) {
    cartAttributesUpdate(cartId: $cartId, attributes: $attributes) {
      cart { ...CartFields }
      userErrors { field message }
    }
  }
`

// Set custom key/value attributes on the cart. These carry through checkout and land on the ORDER
// as note attributes — the Phase 4 affiliate commission webhook reads `motion_ref` from there to
// attribute the sale. Does NOT touch discount codes, so it never conflicts with MIXBOX/BOXFIRST/STEVE.
export async function updateCartAttributes(
  cartId: string,
  attributes: { key: string; value: string }[],
): Promise<Cart> {
  const data = await shopifyFetch<{ cartAttributesUpdate: CartMutationResult }>(
    CART_ATTRIBUTES_UPDATE_MUTATION,
    { cartId, attributes },
    true,
  )
  const cart = checkedCart(data.cartAttributesUpdate)
  if (attributes.some(expected => !cart.attributes?.some(actual => actual.key === expected.key && actual.value === expected.value)))
    throw new Error('Your referral could not be confirmed. Please try again.')
  return cart
}

/** Confirm the referral in Shopify before checkout; never silently discard a failed attribution. */
export async function ensureCartReferral(cartId: string, explicitCode?: string): Promise<Cart | null> {
  const currentCode = getRefCode()
  // Never accept ALLIN supplied by an input, old cookie, or main-shop checkout.
  const code = explicitCode === 'ALLIN' && !isBrendanPage() ? currentCode : explicitCode ?? currentCode
  const cart = await getCart(cartId)
  if (!cart) return null
  const savedCode = cart.attributes?.find(a => a.key === REF_ATTR)?.value
  if (code === 'ALLIN') {
    // Only carts created atomically on Brendan's page can qualify. Never convert an existing shop cart.
    if (!isBrendanCart(cart.attributes)) throw new Error('Your referral could not be confirmed. Please start a new box on Brendan’s page.')
    return cart
  }
  if (savedCode?.toUpperCase() === 'ALLIN' || cart.attributes?.some(a => a.key === REF_SOURCE_ATTR && a.value === '/brendan-allen')) {
    return updateCartAttributes(cartId, referralAttributes(code ?? 'DIRECT', cart.attributes))
  }
  if (!code || (savedCode === code && (!getReferralProof() || cart.attributes?.some(a => a.key === 'motion_ref_proof' && a.value === getReferralProof())))) return cart
  return updateCartAttributes(cartId, referralAttributes(code, cart.attributes))
}

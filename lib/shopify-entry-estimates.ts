import 'server-only'
import { giveawayEmailIdentity } from './giveaway-email'
import { estimatePurchaseEntries, type EntryPurchase, type EntryPurchaseLine, type PurchaseEntryEstimate } from './purchase-entry-estimate'
import { purchaseEntryRate, type PurchaseRateResolver } from './purchase-entry-rate'

const DOMAIN = 'xj6z14-1c.myshopify.com'
const VERSION = '2026-10'
// Tokenized email prefixes can also match domains (for example g* and Gmail).
// Use Shopify's full page size so those complete scans fit the request deadline.
const PAGE_SIZE = 250
const CUSTOMER = 'customer { id defaultEmailAddress { emailAddress } }'
const LINES = `pageInfo { hasNextPage endCursor } nodes {
  id currentQuantity isGiftCard sellingPlan { name } product { id }
  priceAfterAllDiscountsBeforeTaxesSet { shopMoney { amount currencyCode } }
}`
export const ENTRY_ORDERS_QUERY = `query EntryOrders($query: String!, $after: String) {
  orders(first: ${PAGE_SIZE}, query: $query, after: $after, sortKey: CREATED_AT) {
    pageInfo { hasNextPage endCursor }
    nodes { id email createdAt test cancelledAt displayFinancialStatus ${CUSTOMER} }
  }
}`
export const ENTRY_CUSTOMERS_QUERY = `query EntryCustomers($query: String!, $after: String) {
  customers(first: ${PAGE_SIZE}, query: $query, after: $after) {
    pageInfo { hasNextPage endCursor }
    nodes { id defaultEmailAddress { emailAddress } }
  }
}`
export const ENTRY_LINES_QUERY = `query EntryOrderLines($id: ID!, $after: String) {
  order(id: $id) { id email ${CUSTOMER} lineItems(first: 50, after: $after) { ${LINES} } }
}`

type Config = { clientId: string; clientSecret: string }
const record = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === 'object' && !Array.isArray(v)
const text = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 1000
const missingEmail = (v: unknown) => v === null || (typeof v === 'string' && v.trim() === '')

function customer(value: unknown): { id: string; email: string | null } | null {
  if (value === null) return null
  if (!record(value) || !text(value.id) || !/^gid:\/\/shopify\/Customer\/\d+$/.test(value.id)) throw new Error('Invalid customer')
  if (value.defaultEmailAddress === null) return { id: value.id, email: null }
  const address = record(value.defaultEmailAddress) ? value.defaultEmailAddress.emailAddress : null
  const email = giveawayEmailIdentity(address)
  if (!email) throw new Error('Invalid customer email')
  return { id: value.id, email }
}

function connection(value: unknown) {
  if (!record(value) || !Array.isArray(value.nodes) || !record(value.pageInfo)
    || typeof value.pageInfo.hasNextPage !== 'boolean') throw new Error('Incomplete history')
  const after = value.pageInfo.hasNextPage ? value.pageInfo.endCursor : null
  if (after !== null && !text(after)) throw new Error('Incomplete pagination')
  return { nodes: value.nodes as unknown[], after: after as string | null }
}

function line(value: unknown): EntryPurchaseLine {
  if (!record(value) || !text(value.id) || typeof value.isGiftCard !== 'boolean'
    || !Number.isSafeInteger(value.currentQuantity) || Number(value.currentQuantity) < 0
    || !(value.sellingPlan === null || record(value.sellingPlan))) throw new Error('Invalid line')
  const bag = value.priceAfterAllDiscountsBeforeTaxesSet
  const money = record(bag) && record(bag.shopMoney) ? bag.shopMoney : null
  if (!money || typeof money.amount !== 'string' || !/^\d{1,12}(?:\.\d{1,2})?$/.test(money.amount)
    || typeof money.currencyCode !== 'string') throw new Error('Invalid line price')
  const productId = record(value.product) && text(value.product.id) ? value.product.id : null
  if (value.product !== null && productId === null) throw new Error('Invalid product')
  return { id: value.id, productId, subscription: value.sellingPlan !== null,
    giftCard: value.isGiftCard, quantity: Number(value.currentQuantity),
    netCents: Math.round(Number(money.amount) * 100), currency: money.currencyCode }
}

async function body(response: Response): Promise<Record<string, unknown>> {
  if (!response.ok || !response.body) throw new Error('Shopify unavailable')
  const reader = response.body.getReader()
  let bytes = 0
  const chunks: Uint8Array[] = []
  try {
    while (true) {
      const part = await reader.read()
      if (part.done) break
      bytes += part.value.byteLength
      if (bytes > 2 * 1024 * 1024) { await reader.cancel(); throw new Error('Response too large') }
      chunks.push(part.value)
    }
    const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    if (!record(parsed)) throw new Error('Invalid response')
    return parsed
  } finally { reader.releaseLock() }
}

/** Complete historical read. Never treats a 60-day or truncated history as zero. */
export function createPurchaseEntryReader(config: Config, fetchImpl: typeof fetch = fetch, now: () => number = Date.now, rateForPurchase: PurchaseRateResolver = purchaseEntryRate) {
  let cached: { value: string; expires: number } | null = null
  return async function read(verifiedEmail: string): Promise<PurchaseEntryEstimate> {
    const owner = giveawayEmailIdentity(verifiedEmail)
    if (!owner) return { status: 'unavailable', source: 'shopify' }
    const signal = AbortSignal.timeout(35_000)
    try {
      if (!cached || cached.expires <= now()) {
        const auth = await body(await fetchImpl(`https://${DOMAIN}/admin/oauth/access_token`, {
          method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
          body: new URLSearchParams({ grant_type: 'client_credentials', client_id: config.clientId, client_secret: config.clientSecret }),
          signal, cache: 'no-store', redirect: 'error',
        }))
        const scopes = typeof auth.scope === 'string' ? auth.scope.split(',').map(s => s.trim()) : []
        if (!text(auth.access_token) || typeof auth.expires_in !== 'number' || !Number.isFinite(auth.expires_in)
          || auth.expires_in <= 0 || !scopes.includes('read_orders') || !scopes.includes('read_all_orders')
          || !scopes.includes('read_customers')) throw new Error('Complete order and customer access required')
        cached = { value: auth.access_token, expires: now() + Math.max(0, Math.min(auth.expires_in, 86400) - 300) * 1000 }
      }
      async function query(document: string, variables: Record<string, unknown>) {
        const response = await fetchImpl(`https://${DOMAIN}/admin/api/${VERSION}/graphql.json`, {
          method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Shopify-Access-Token': cached!.value },
          body: JSON.stringify({ query: document, variables }), signal, cache: 'no-store', redirect: 'error',
        })
        if ([401, 403].includes(response.status)) cached = null
        const parsed = await body(response)
        if (parsed.errors || !record(parsed.data)) throw new Error('Order history unavailable')
        return parsed.data
      }
      // Shopify does not normalize Gmail searches. A prefix search covers every
      // dotted/plus alias; the exact verified inbox check below is the boundary.
      // Read the complete result, or fail closed, rather than report a partial total.
      const search = owner.endsWith('@gmail.com') ? `email:${owner[0]}*` : `email:${JSON.stringify(owner)}`
      async function scan(document: string, field: 'orders' | 'customers', search: string) {
        const nodes: Record<string, unknown>[] = []
        const cursors = new Set<string>(), ids = new Set<string>()
        let after: string | null = null
        for (let page = 0; page < 100; page++) {
          const items = connection((await query(document, { query: search, after }))[field])
          if (items.nodes.length > PAGE_SIZE) throw new Error('Invalid page')
          for (const raw of items.nodes) {
            if (!record(raw) || !text(raw.id) || ids.has(raw.id)) throw new Error('Invalid or repeated record')
            ids.add(raw.id); nodes.push(raw)
          }
          if (!items.after) return nodes
          if (cursors.has(items.after)) throw new Error('Repeated page')
          cursors.add(items.after); after = items.after
        }
        throw new Error('Incomplete history')
      }
      const [emailOrders, profiles] = await Promise.all([
        scan(ENTRY_ORDERS_QUERY, 'orders', `${search} test:false`),
        scan(ENTRY_CUSTOMERS_QUERY, 'customers', `${search} orders_count:>0`),
      ])
      const customerIds = new Set<string>()
      for (const profile of profiles) {
        const linked = customer(profile)
        if (linked?.email === owner) customerIds.add(linked.id)
      }
      // A previous checkout on the exact same customer ID can identify a
      // phone-only profile. Its complete history must have just one inbox.
      for (const raw of emailOrders) if (giveawayEmailIdentity(raw.email) === owner) {
        const linked = customer(raw.customer)
        if (linked && (linked.email === null || linked.email === owner)) customerIds.add(linked.id)
      }
      if (customerIds.size > 100) throw new Error('Too many matching profiles')
      const historicalOwners = new Set<string>()
      const candidates = new Map<string, Record<string, unknown>>()
      for (const raw of emailOrders) if (giveawayEmailIdentity(raw.email) === owner) candidates.set(String(raw.id), raw)
      for (const id of customerIds) {
        const orders = await scan(ENTRY_ORDERS_QUERY, 'orders', `customer_id:${id.split('/').at(-1)} test:false`)
        const inboxes = new Set<string>()
        let profileEmail: string | null | undefined
        for (const raw of orders) {
          const linked = customer(raw.customer)
          if (linked?.id !== id || (profileEmail !== undefined && profileEmail !== linked.email)) throw new Error('Customer changed during lookup')
          profileEmail = linked.email
          if (!missingEmail(raw.email)) {
            const email = giveawayEmailIdentity(raw.email)
            if (!email) throw new Error('Invalid historical email')
            inboxes.add(email)
          }
        }
        if (profileEmail === null && inboxes.size === 1 && inboxes.has(owner)) historicalOwners.add(id)
        for (const raw of orders) {
          const previous = candidates.get(String(raw.id))
          if (previous && JSON.stringify(previous) !== JSON.stringify(raw)) throw new Error('Order changed during lookup')
          candidates.set(String(raw.id), raw)
        }
      }
      function owns(raw: Record<string, unknown>) {
        // An existing checkout email always wins. Never move someone else's
        // emailed order to the profile's current address.
        if (!missingEmail(raw.email)) return giveawayEmailIdentity(raw.email) === owner
        const linked = customer(raw.customer)
        return Boolean(linked && (linked.email === owner || (linked.email === null && historicalOwners.has(linked.id))))
      }
      const purchases: EntryPurchase[] = []
      for (const raw of candidates.values()) {
        if (!owns(raw)) continue
        if (!text(raw.id) || !text(raw.createdAt) || !text(raw.displayFinancialStatus)
          || typeof raw.test !== 'boolean' || !(raw.cancelledAt === null || text(raw.cancelledAt))) throw new Error('Invalid order')
        // Only fetch product details after matching the verified inbox. This
        // keeps Gmail alias scans cheap and avoids fetching other buyers' items.
        const lines: EntryPurchaseLine[] = []
        let lineAfter: string | null = null
        const lineCursors = new Set<string>()
        for (let page = 0; page < 100; page++) {
          const next: unknown = (await query(ENTRY_LINES_QUERY, { id: raw.id, after: lineAfter })).order
          if (!record(next) || next.id !== raw.id || !owns(next)
            || JSON.stringify(next.customer) !== JSON.stringify(raw.customer)) throw new Error('Invalid order owner')
          const more = connection(next.lineItems)
          if (more.nodes.length > 50) throw new Error('Invalid line page')
          lines.push(...more.nodes.map(line))
          lineAfter = more.after
          if (!lineAfter) break
          if (lineCursors.has(lineAfter)) throw new Error('Repeated line page')
          lineCursors.add(lineAfter)
        }
        if (lineAfter) throw new Error('Incomplete line history')
        purchases.push({ id: raw.id, email: owner, createdAt: raw.createdAt,
          test: raw.test, cancelled: raw.cancelledAt !== null, paymentStatus: raw.displayFinancialStatus, lines })
      }
      return estimatePurchaseEntries(verifiedEmail, purchases, new Date(now()), rateForPurchase)
    } catch {
      // Provider failures and capped scans are unknown, never a fabricated zero.
      return { status: 'unavailable', source: 'shopify' }
    }
  }
}

let active: { key: string; read: ReturnType<typeof createPurchaseEntryReader> } | undefined
export async function getPurchaseEntryEstimate(email: string): Promise<PurchaseEntryEstimate> {
  // Dedicated credentials avoid changing the affiliate app's existing scopes.
  const clientId = process.env.SHOPIFY_ENTRIES_CLIENT_ID?.trim()
  const clientSecret = process.env.SHOPIFY_ENTRIES_CLIENT_SECRET?.trim()
  if (!clientId || !clientSecret) return { status: 'not_configured', source: 'shopify' }
  const key = `${clientId}\0${clientSecret}`
  if (active?.key !== key) active = { key, read: createPurchaseEntryReader({ clientId, clientSecret }) }
  return active.read(email)
}

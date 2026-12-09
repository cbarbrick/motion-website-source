import 'server-only'

const DOMAIN = 'xj6z14-1c.myshopify.com'
const API_VERSION = '2026-10'
const MAX_BYTES = 256 * 1024
const QUERY = `query SupportOrders($query: String!) {
  orders(first: 5, query: $query, sortKey: CREATED_AT, reverse: true) {
    pageInfo { hasNextPage }
    nodes {
      id name email createdAt displayFinancialStatus displayFulfillmentStatus cancelledAt
      totalPriceSet { presentmentMoney { amount currencyCode } }
      totalReceivedSet { presentmentMoney { amount currencyCode } }
      totalRefundedSet { presentmentMoney { amount currencyCode } }
      fulfillments(first: 10) {
        displayStatus
        trackingInfo(first: 5) { company number url }
      }
    }
  }
}`

export type OrderMoney = { amount: string; currency: string }
export type SupportOrder = {
  id: string; number: string; createdAt: string; cancelled: boolean
  paymentStatus: string; fulfillmentStatus: string
  total: OrderMoney; received: OrderMoney; refunded: OrderMoney
  shipments: { status: string; tracking: { company: string; number: string; url: string | null }[] }[]
}
export type SupportOrderSummary =
  | { status: 'available'; orders: SupportOrder[]; hasMore: boolean; updatedAt: string }
  | { status: 'not_configured' | 'unavailable' }

const record = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const shortText = (v: unknown, limit = 160) => typeof v === 'string' && v.length <= limit && !/[\u0000-\u001f\u007f]/.test(v) ? v : null
const email = (v: unknown) => typeof v === 'string' && v.length <= 254 && /^[^\s<>@"\\]+@[^\s<>@"\\]+\.[^\s<>@"\\]+$/.test(v.trim()) ? v.trim().toLowerCase() : null

function money(value: unknown): OrderMoney {
  const item = record(value) && record(value.presentmentMoney) ? value.presentmentMoney : null
  if (!item || typeof item.amount !== 'string' || !/^\d{1,12}(?:\.\d{1,4})?$/.test(item.amount)
    || typeof item.currencyCode !== 'string' || !/^[A-Z]{3}$/.test(item.currencyCode)) throw new Error('Invalid amount')
  return { amount: item.amount, currency: item.currencyCode }
}

function trackingUrl(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 2048) return null
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password && url.hostname.includes('.')
      && !/^(localhost|127\.|0\.|10\.|192\.168\.|169\.254\.)/.test(url.hostname) ? url.href : null
  } catch { return null }
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  if (!response.ok || !response.body) throw new Error('Shopify unavailable')
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let length = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      length += value.byteLength
      if (length > MAX_BYTES) { await reader.cancel(); throw new Error('Response too large') }
      chunks.push(value)
    }
    const body: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    if (!record(body)) throw new Error('Invalid response')
    return body
  } finally { reader.releaseLock() }
}

// A dedicated read-only client; affiliate mutations are never imported here.
// The fixed shop domain prevents credentials from being sent to another host.
export function createShopifyOrderReader(
  config: { clientId: string; clientSecret: string },
  fetchImpl: typeof fetch = fetch,
  now: () => number = Date.now,
) {
  let cached: { token: string; expires: number } | null = null
  let tokenRequest: Promise<string> | null = null

  async function token(signal: AbortSignal): Promise<string> {
    if (cached && cached.expires > now()) return cached.token
    if (tokenRequest) return tokenRequest
    tokenRequest = (async () => {
      const body = await readJson(await fetchImpl(`https://${DOMAIN}/admin/oauth/access_token`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ client_id: config.clientId, client_secret: config.clientSecret, grant_type: 'client_credentials' }),
        signal, redirect: 'error', cache: 'no-store',
      }))
      if (typeof body.access_token !== 'string' || !body.access_token || body.access_token.length > 4096
        || typeof body.expires_in !== 'number' || !Number.isFinite(body.expires_in) || body.expires_in <= 0) throw new Error('Invalid authorization')
      if (typeof body.scope === 'string' && !body.scope.split(',').map(s => s.trim()).includes('read_orders')) throw new Error('Missing order access')
      cached = { token: body.access_token, expires: now() + Math.max(0, Math.min(body.expires_in, 86400) - 300) * 1000 }
      return body.access_token
    })()
    try { return await tokenRequest } finally { tokenRequest = null }
  }

  return async function lookup(verifiedEmail: string): Promise<SupportOrderSummary> {
    const owner = email(verifiedEmail)
    if (!owner) return { status: 'unavailable' }
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 12_000)
    try {
      const accessToken = await token(controller.signal)
      const since = new Date(now() - 60 * 86400000).toISOString()
      const response = await fetchImpl(`https://${DOMAIN}/admin/api/${API_VERSION}/graphql.json`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': accessToken, Accept: 'application/json' },
        body: JSON.stringify({ query: QUERY, variables: { query: `email:${JSON.stringify(owner)} created_at:>=${since}` } }),
        signal: controller.signal, redirect: 'error', cache: 'no-store',
      })
      if (response.status === 401 || response.status === 403) cached = null
      const body = await readJson(response)
      if (body.errors || !record(body.data) || !record(body.data.orders)) throw new Error('Order lookup unavailable')
      const connection = body.data.orders
      if (!Array.isArray(connection.nodes) || connection.nodes.length > 5 || !record(connection.pageInfo)
        || typeof connection.pageInfo.hasNextPage !== 'boolean') throw new Error('Invalid order list')
      const orders: SupportOrder[] = []
      for (const item of connection.nodes) {
        // Shopify search is not the authorization boundary: exact-match every order.
        if (!record(item) || !email(item.email)) throw new Error('Invalid order owner')
        if (email(item.email) !== owner) continue
        const id = shortText(item.id), number = shortText(item.name), createdAt = shortText(item.createdAt)
        if (!id || !number || !createdAt || !Number.isFinite(Date.parse(createdAt)) || !Array.isArray(item.fulfillments)
          || item.fulfillments.length > 10) throw new Error('Invalid order')
        const shipments = item.fulfillments.map(shipment => {
          if (!record(shipment) || !Array.isArray(shipment.trackingInfo) || shipment.trackingInfo.length > 5) throw new Error('Invalid shipment')
          return { status: shortText(shipment.displayStatus) || 'UPDATE_UNAVAILABLE', tracking: shipment.trackingInfo.map(info => {
            if (!record(info)) throw new Error('Invalid tracking')
            return { company: shortText(info.company) || 'Carrier', number: shortText(info.number) || '', url: trackingUrl(info.url) }
          }) }
        })
        orders.push({ id, number, createdAt, cancelled: Boolean(item.cancelledAt),
          paymentStatus: shortText(item.displayFinancialStatus) || 'UPDATE_UNAVAILABLE',
          fulfillmentStatus: shortText(item.displayFulfillmentStatus) || 'UPDATE_UNAVAILABLE',
          total: money(item.totalPriceSet), received: money(item.totalReceivedSet), refunded: money(item.totalRefundedSet), shipments,
        })
      }
      return { status: 'available', orders, hasMore: connection.pageInfo.hasNextPage, updatedAt: new Date(now()).toISOString() }
    } catch {
      // Errors can contain private customer data or credentials. Never log/forward them.
      return { status: 'unavailable' }
    } finally { clearTimeout(timeout) }
  }
}

let active: { configKey: string; lookup: ReturnType<typeof createShopifyOrderReader> } | null = null
export async function getSupportOrdersForEmail(verifiedEmail: string): Promise<SupportOrderSummary> {
  const clientId = process.env.SHOPIFY_ADMIN_CLIENT_ID?.trim()
  const clientSecret = process.env.SHOPIFY_ADMIN_CLIENT_SECRET?.trim()
  if (!clientId || !clientSecret) return { status: 'not_configured' }
  const configKey = `${clientId}\0${clientSecret}`
  if (!active || active.configKey !== configKey) active = { configKey, lookup: createShopifyOrderReader({ clientId, clientSecret }) }
  return active.lookup(verifiedEmail)
}

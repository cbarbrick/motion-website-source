import 'server-only'
import { createHmac, randomBytes } from 'node:crypto'
import { giveawayEmailIdentity as normalizedEmail } from './giveaway-email'

const API_ORIGIN = 'https://app.viralsweep.com'
const PAGE_SIZE = 500
const MAX_PAGES = 200
const POOL_TIMEOUT_MS = 45_000
const LOOKUP_TIMEOUT_MS = 8_000
const CACHE_MS = 5 * 60_000
const RETRY_MS = 30_000
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024

export type GiveawaySummary =
  | {
      status: 'available'
      source: 'viralsweep'
      /** Recorded entries for this entrant; not a confirmation of final eligibility. */
      entries: number
      /** Complete recorded pool, not a final eligibility determination. */
      totalRecordedEntries: number | null
      oddsBasis: 'recorded_entries_estimate' | null
      winChancePercent: number | null
      oddsUnavailableReason: 'recorded_total_unavailable' | 'empty_pool' | null
      updatedAt: string
    }
  | {
      status: 'not_found' | 'not_configured' | 'unavailable'
      source: 'viralsweep'
    }

/**
 * Conditional probability for ONE winner drawn uniformly from the given pool.
 * The recorded pool produces an estimate only: final eligibility, unrecorded
 * mail-in entries, and later changes can alter the actual winning probability.
 * https://support.viralsweep.com/en/articles/9272631-draw-winners
 */
export function calculateSingleWinnerChancePercent(
  entrantEntries: number,
  totalEntries: number,
): number | null {
  if (
    !Number.isSafeInteger(entrantEntries) ||
    !Number.isSafeInteger(totalEntries) ||
    entrantEntries < 0 ||
    totalEntries <= 0 ||
    entrantEntries > totalEntries
  ) return null
  return (entrantEntries / totalEntries) * 100
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function entryCount(value: unknown): number | null {
  if (typeof value === 'string' && !/^\d{1,16}$/.test(value)) return null
  if (typeof value !== 'string' && typeof value !== 'number') return null
  const count = Number(value)
  return Number.isSafeInteger(count) && count >= 0 ? count : null
}

async function readResponse(response: Response): Promise<unknown> {
  if (!response.ok || !response.body) throw new Error('ViralSweep unavailable')
  const declaredSize = response.headers.get('content-length')
  if (declaredSize && Number(declaredSize) > MAX_RESPONSE_BYTES) {
    await response.body.cancel()
    throw new Error('ViralSweep response too large')
  }
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let bytes = 0
  let text = ''
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > MAX_RESPONSE_BYTES) {
        await reader.cancel()
        throw new Error('ViralSweep response too large')
      }
      text += decoder.decode(value, { stream: true })
    }
    text += decoder.decode()
    return JSON.parse(text) as unknown
  } finally {
    reader.releaseLock()
  }
}

type Configuration = { key: string; promotionId: string }
type Snapshot = { counts: Map<string, number>; total: number; startedAt: number }
const source = 'viralsweep' as const

/**
 * Server-only read adapter. The caller must authenticate the email's owner,
 * rate limit, and return private/no-store responses. Only documented GETs run.
 *
 * Cache one complete scan for five minutes. Retain only keyed email digests and
 * counts in process memory, never raw emails, profiles, IPs, or login links.
 * Numerator and denominator come from the same scan. ViralSweep does not offer
 * an atomic snapshot or eligibility flags; this is explicitly a current estimate.
 */
export function createGiveawayReader(
  config: Configuration,
  fetchImpl: typeof fetch = fetch,
  now: () => number = Date.now,
) {
  const salt = randomBytes(32)
  const identity = (email: string) => createHmac('sha256', salt).update(email).digest('hex')
  let cached: Snapshot | null = null
  let inFlight: Promise<Snapshot | null> | null = null
  let retryAfter = 0

  async function pageEntries(page: number, count: number, signal: AbortSignal, email?: string) {
    const url = new URL(`/api/entries/${encodeURIComponent(config.promotionId)}`, API_ORIGIN)
    url.searchParams.set('page', String(page))
    url.searchParams.set('count', String(count))
    if (email) url.searchParams.set('query', email)
    const response = await fetchImpl(url, {
      method: 'GET',
      headers: { Accept: 'application/json', 'x-api-key': config.key },
      cache: 'no-store', redirect: 'error', signal,
    })
    const body = await readResponse(response)
    if (!record(body) || body.error || !Array.isArray(body.entries) || body.entries.length > count) {
      throw new Error('ViralSweep unavailable')
    }
    return body.entries as unknown[]
  }

  async function scanPool(): Promise<Snapshot | null> {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), POOL_TIMEOUT_MS)
    const snapshot: Snapshot = { counts: new Map(), total: 0, startedAt: now() }
    try {
      for (let page = 1; page <= MAX_PAGES; page++) {
        const entries = await pageEntries(page, PAGE_SIZE, controller.signal)
        // Require an empty terminal page, even if the provider caps page size.
        if (entries.length === 0) return snapshot
        for (const entrant of entries) {
          if (!record(entrant)) return null
          const email = normalizedEmail(entrant.email)
          const count = entryCount(entrant.entries_total)
          if (!email || count === null) return null
          const digest = identity(email)
          // Overlapping/changing pages and duplicate identities are ambiguous.
          if (snapshot.counts.has(digest) || !Number.isSafeInteger(snapshot.total + count)) return null
          snapshot.counts.set(digest, count)
          snapshot.total += count
        }
      }
      return null // Never publish a capped or partial pool.
    } catch {
      return null // Never log a provider body, email, key, or upstream URL.
    } finally {
      clearTimeout(timeout)
    }
  }

  async function pool(): Promise<Snapshot | null> {
    if (cached && now() - cached.startedAt < CACHE_MS) return cached
    cached = null // Never mix a fresh numerator with an expired denominator.
    if (inFlight) return inFlight
    if (now() < retryAfter) return null
    inFlight = scanPool().then(snapshot => {
      if (snapshot) {
        cached = snapshot
        // Also remove expired records when no further request arrives.
        const expiry = setTimeout(() => { if (cached === snapshot) cached = null }, Math.max(0, CACHE_MS - (now() - snapshot.startedAt)))
        expiry.unref?.()
      } else retryAfter = now() + RETRY_MS
      return snapshot
    }).finally(() => { inFlight = null })
    return inFlight
  }

  // If a complete pool cannot be read, keep the personal count useful without
  // inventing odds. Wildcard search must be exact-matched and fully paginated.
  async function personalCount(email: string): Promise<GiveawaySummary> {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), LOOKUP_TIMEOUT_MS)
    let matched: number | null = null
    try {
      for (let page = 1; page <= 5; page++) {
        const entries = await pageEntries(page, 25, controller.signal, email)
        for (const entrant of entries) {
          if (!record(entrant) || !normalizedEmail(entrant.email)) return { status: 'unavailable', source }
          if (normalizedEmail(entrant.email) !== email) continue
          if (matched !== null) return { status: 'unavailable', source }
          matched = entryCount(entrant.entries_total)
          if (matched === null) return { status: 'unavailable', source }
        }
        if (entries.length === 0) {
          if (matched === null) return { status: 'not_found', source }
          return {
            status: 'available', source, entries: matched,
            totalRecordedEntries: null, oddsBasis: null, winChancePercent: null,
            oddsUnavailableReason: 'recorded_total_unavailable', updatedAt: new Date(now()).toISOString(),
          }
        }
      }
      return { status: 'unavailable', source }
    } catch {
      return { status: 'unavailable', source }
    } finally {
      clearTimeout(timeout)
    }
  }

  return async function readGiveaway(verifiedEmail: string): Promise<GiveawaySummary> {
    const email = normalizedEmail(verifiedEmail)
    if (!email || !/^[A-Za-z0-9_-]{1,100}$/.test(config.promotionId)) return { status: 'unavailable', source }
    if (!config.key) return { status: 'not_configured', source }
    const snapshot = await pool()
    if (!snapshot) return personalCount(email)
    const entries = snapshot.counts.get(identity(email))
    if (entries === undefined) return { status: 'not_found', source }
    const percent = calculateSingleWinnerChancePercent(entries, snapshot.total)
    return {
      status: 'available', source, entries, totalRecordedEntries: snapshot.total,
      oddsBasis: percent === null ? null : 'recorded_entries_estimate',
      winChancePercent: percent,
      oddsUnavailableReason: percent === null ? 'empty_pool' : null,
      updatedAt: new Date(snapshot.startedAt).toISOString(),
    }
  }
}

let reader: { key: string; promotionId: string; read: ReturnType<typeof createGiveawayReader> } | undefined

export async function getGiveawaySummaryForEmail(verifiedEmail: string): Promise<GiveawaySummary> {
  if (!normalizedEmail(verifiedEmail)) return { status: 'unavailable', source }
  const key = process.env.VIRALSWEEP_API_KEY?.trim()
  const promotionId = process.env.VIRALSWEEP_PROMOTION_ID?.trim()
  if (!key || !promotionId) return { status: 'not_configured', source }
  if (reader?.key !== key || reader.promotionId !== promotionId) {
    reader = { key, promotionId, read: createGiveawayReader({ key, promotionId }) }
  }
  return reader.read(verifiedEmail)
}

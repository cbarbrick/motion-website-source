import 'server-only'
import { createHash, createHmac } from 'node:crypto'
import { getSupportCodeStore } from '@/lib/support-code-store'

// Bounded, per-process throttling for the local integration. Before a scaled
// deployment, add a shared/edge rate limit; this does not coordinate instances.
export function createSupportRateLimiter(now = () => Date.now(), capacity = 10000) {
  const buckets = new Map<string, { hits: number; reset: number }>()
  return async (key: string, limit: number, windowSeconds: number): Promise<boolean> => {
    if (!Number.isSafeInteger(limit) || limit < 1 || !Number.isSafeInteger(windowSeconds) || windowSeconds < 1) return false
    const time = now()
    const hash = createHash('sha256').update(key).digest('hex')
    let bucket = buckets.get(hash)
    if (!bucket || bucket.reset <= time) {
      if (buckets.size >= capacity) {
        for (const [id, value] of buckets) if (value.reset <= time) buckets.delete(id)
        if (buckets.size >= capacity && !bucket) return false
      }
      bucket = { hits: 0, reset: time + windowSeconds * 1000 }
      buckets.set(hash, bucket)
    }
    if (bucket.hits >= limit) return false
    bucket.hits += 1
    return true
  }
}

const localRateLimit = createSupportRateLimiter()
export async function consumeSupportRateLimit(key: string, limit: number, windowSeconds: number): Promise<boolean> {
  if (process.env.NODE_ENV === 'development' && !process.env.VERCEL) return localRateLimit(key, limit, windowSeconds)
  const secret = process.env.SUPPORT_SESSION_SECRET?.trim()
  if (!secret || !/^[a-f0-9]{64}$/i.test(secret) || !Number.isSafeInteger(limit) || limit < 1
    || !Number.isSafeInteger(windowSeconds) || windowSeconds < 1) return false
  const hash = createHmac('sha256', Buffer.from(secret, 'hex')).update(`support-lookup:${key}`).digest('hex')
  try {
    const store = await getSupportCodeStore()
    return await store.limit(hash, limit, windowSeconds * 1000, Date.now())
  } catch { return false }
}

import 'server-only'
// Loox reviews — Merchant API. Runs server-side only (the secret key returns customer PII,
// so it must never be exposed to the browser). We only surface rating + body + name.

export interface SiteReview {
  initial: string
  name: string
  stars: number
  quote: string
  img: string | null
}

interface LooxReview {
  rating: number
  body: string
  status: string
  isFeatured?: boolean
  reviewer?: { name?: string; firstName?: string }
  media?: { type: string; url: string }[]
}

export async function getLooxReviews(limit = 10): Promise<SiteReview[]> {
  const storeId = process.env.LOOX_PUBLIC_STORE_ID
  const key = process.env.LOOX_API_KEY
  if (!storeId || !key) return []

  try {
    const res = await fetch(
      `https://api.loox.io/api/v1/store/${storeId}/product-reviews?limit=30&rating=5`,
      { headers: { 'X-Api-Secret-Key': key }, next: { revalidate: 3600 } }
    )
    if (!res.ok) return []
    const data = await res.json()
    const raw: LooxReview[] = Array.isArray(data?.reviews) ? data.reviews : []

    return raw
      .filter(r => r.status === 'published' && typeof r.body === 'string' && r.body.trim().length >= 15)
      .map(r => {
        const name = (r.reviewer?.name || r.reviewer?.firstName || 'Verified buyer').trim()
        const parts = name.split(/\s+/).filter(Boolean)
        const initial = ((parts[0]?.[0] || 'M') + (parts[1]?.[0] || '')).toUpperCase()
        return {
          initial,
          name,
          stars: r.rating,
          quote: r.body.trim(),
          img: r.media?.find(m => m.type === 'photo')?.url ?? null,
        }
      })
      .slice(0, limit)
  } catch {
    return []
  }
}

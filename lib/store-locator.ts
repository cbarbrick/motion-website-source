import { fullAddress, milesBetween, type Store } from './stores'

export interface StoreOrigin { lat: number; lng: number; label: string }
export const storeKey = (store: Store) => `${store.name}|${store.street}|${store.city}`

const stateNames: Record<string, string> = {
  MN: 'Minnesota', TN: 'Tennessee', VA: 'Virginia', WI: 'Wisconsin',
}
const normalize = (value: string) => value.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim()

// Search our own retailer directory. No third-party address lookup or autocomplete.
export function matchStores(stores: Store[], query: string) {
  const tokens = normalize(query).split(/\s+/).filter(Boolean)
  if (!tokens.length) return []
  return stores.filter(store => {
    const words = normalize(`${store.name} ${fullAddress(store)} ${stateNames[store.state] ?? ''}`).split(' ')
    return tokens.every(token => words.some(word => token.length <= 2 ? word === token : word.startsWith(token)))
  })
}

export function rankStores(stores: Store[], origin: StoreOrigin | null) {
  const ranked = stores.map(store => ({ store, miles: origin ? milesBetween(origin, store) : null }))
  return origin ? ranked.sort((a, b) => a.miles! - b.miles!) : ranked
}

const zipCache = new Map<string, StoreOrigin>()

// User-submitted US ZIP lookup only. Cache for this session and bound request time.
export async function lookupZip(zip: string, signal?: AbortSignal): Promise<StoreOrigin | null> {
  if (!/^\d{5}$/.test(zip)) return null
  const cached = zipCache.get(zip)
  if (cached) return cached
  const response = await fetch(`https://api.zippopotam.us/us/${zip}`, {
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(8000)]) : AbortSignal.timeout(8000),
  })
  if (response.status === 404) return null
  if (!response.ok) throw new Error('ZIP lookup unavailable')
  const data = await response.json()
  const place = data.places?.[0]
  if (!place) return null
  if (typeof place.latitude !== 'string' || !place.latitude.trim() || typeof place.longitude !== 'string' || !place.longitude.trim()) return null
  const lat = Number(place.latitude)
  const lng = Number(place.longitude)
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null
  const origin = { lat, lng, label: `${place['place name']}, ${place['state abbreviation']} ${zip}` }
  zipCache.set(zip, origin)
  return origin
}

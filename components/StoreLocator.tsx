'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { STORES, directionsUrl, type Store } from '@/lib/stores'
import { lookupZip, matchStores, rankStores, storeKey, type StoreOrigin } from '@/lib/store-locator'
import s from './StoreLocator.module.css'

const StoreMap = dynamic(() => import('./StoreMap'), {
  ssr: false,
  loading: () => <div className={s.mapLoading} role="status">Loading your map…</div>,
})

function Pin({ className }: { className?: string }) {
  return <svg className={className} width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></svg>
}

function StoreCard({ store, miles, active, index, onSelect }: {
  store: Store; miles: number | null; active: boolean; index: number; onSelect: () => void
}) {
  return <li className={`${s.card} ${active ? s.activeCard : ''}`} data-store-key={storeKey(store)}>
    <button type="button" className={s.cardSelect} onClick={onSelect} aria-pressed={active} aria-label={`Show ${store.name}, ${store.city}, ${store.street} on map`}>
      <span className={s.cardNumber} aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
      <span className={s.cardCopy}>
        <span className={s.cardName}>{store.name}</span>
        <span className={s.cardAddress}>{store.street}<br />{store.city}, {store.state} {store.zip}</span>
        <span className={s.cardHint}>{active ? 'Selected on map' : 'View on map'}</span>
      </span>
      {miles !== null && <span className={s.distance}>{miles < 10 ? miles.toFixed(1) : Math.round(miles).toLocaleString()}<small>mi away</small></span>}
    </button>
    <div className={s.cardActions}>
      <a href={directionsUrl(store)} target="_blank" rel="noopener noreferrer" aria-label={`Get directions to ${store.name}, ${store.street}`}><Pin />Directions</a>
      {store.phone && <a href={`tel:${store.phone.replace(/[^\d+]/g, '')}`} aria-label={`Call ${store.name} at ${store.phone}`}>Call store</a>}
    </div>
  </li>
}

export default function StoreLocator() {
  const [origin, setOrigin] = useState<StoreOrigin | null>(null)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const [status, setStatus] = useState<'idle' | 'searching' | 'locating'>('idle')
  const [error, setError] = useState('')
  const [selection, setSelection] = useState<{ key: string; revision: number } | null>(null)
  const [viewRevision, setViewRevision] = useState(0)
  const [shownCount, setShownCount] = useState(12)
  const requestRef = useRef(0)
  const abortRef = useRef<AbortController | null>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const mapColumnRef = useRef<HTMLDivElement>(null)
  const busy = status !== 'idle'

  useEffect(() => () => {
    requestRef.current += 1
    abortRef.current?.abort()
  }, [])

  const filtered = useMemo(() => filter ? matchStores(STORES, filter) : STORES, [filter])
  const ranked = useMemo(() => rankStores(filtered, origin), [filtered, origin])
  const mapStores = useMemo(() => ranked.map(result => result.store), [ranked])
  const selectedIndex = selection ? ranked.findIndex(({ store }) => storeKey(store) === selection.key) : -1
  const visibleCount = Math.max(shownCount, selectedIndex + 1)
  const nearest = ranked[0]?.miles
  const farAway = origin !== null && nearest != null && nearest > 50

  const selectStore = useCallback((key: string) => {
    setSelection(previous => ({ key, revision: (previous?.revision ?? 0) + 1 }))
  }, [])
  const selectFromCard = (key: string) => {
    selectStore(key)
    if (window.matchMedia('(max-width: 760px)').matches) {
      mapColumnRef.current?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
    }
  }

  // Keep a pin-selected card visible inside the desktop panel without moving the page.
  useEffect(() => {
    const list = listRef.current
    if (!list || !selection) return
    const card = Array.from(list.children).find(element => (element as HTMLElement).dataset.storeKey === selection.key) as HTMLElement | undefined
    if (card && list.scrollHeight > list.clientHeight) {
      const delta = card.getBoundingClientRect().top - list.getBoundingClientRect().top
      if (delta < 0 || delta + card.offsetHeight > list.clientHeight) list.scrollTop += delta
    }
  }, [selection, visibleCount])

  const resetView = () => {
    setSelection(null)
    setViewRevision(value => value + 1)
  }
  const showAll = () => {
    requestRef.current += 1
    abortRef.current?.abort()
    setOrigin(null); setFilter(''); setQuery(''); setError(''); setStatus('idle'); setShownCount(12)
    resetView()
    listRef.current?.scrollTo({ top: 0 })
  }
  const applyResults = (nextOrigin: StoreOrigin | null, nextFilter: string) => {
    setOrigin(nextOrigin); setFilter(nextFilter); setError(''); setStatus('idle'); setShownCount(12)
    resetView()
    listRef.current?.scrollTo({ top: 0 })
  }

  const runSearch = async (event: React.FormEvent) => {
    event.preventDefault()
    const value = query.trim()
    if (!value) { setError('Enter a ZIP code, city, or store name.'); return }
    const request = ++requestRef.current
    abortRef.current?.abort()
    if (!/^\d{5}(?:-\d{4})?$/.test(value)) {
      if (/^\d+$/.test(value)) { setError('Enter a 5-digit US ZIP code.'); return }
      applyResults(null, value)
      return
    }
    const controller = new AbortController()
    abortRef.current = controller
    setStatus('searching'); setError('')
    try {
      const result = await lookupZip(value.slice(0, 5), controller.signal)
      if (request !== requestRef.current) return
      if (!result) { setError('We couldn’t find that ZIP code. Check the numbers or search by city.'); setStatus('idle'); return }
      applyResults(result, '')
    } catch {
      if (request !== requestRef.current) return
      setStatus('idle')
      setError('ZIP lookup is unavailable right now. You can still search by city or store name.')
    }
  }

  const useMyLocation = () => {
    if (!navigator.geolocation) { setError('Location isn’t available in this browser. Enter a ZIP code instead.'); return }
    const request = ++requestRef.current
    abortRef.current?.abort()
    setStatus('locating'); setError('')
    navigator.geolocation.getCurrentPosition(
      position => {
        if (request !== requestRef.current) return
        setQuery('')
        applyResults({ lat: position.coords.latitude, lng: position.coords.longitude, label: 'your location' }, '')
      },
      () => {
        if (request !== requestRef.current) return
        setStatus('idle'); setError('We couldn’t access your location. Enter a ZIP code instead.')
      },
      { timeout: 10000, maximumAge: 60000, enableHighAccuracy: false },
    )
  }

  const resultsLabel = origin ? `Closest to ${origin.label}` : filter ? `Results for “${filter}”` : 'Explore our retailers'

  return <div className={s.locator}>
    <form className={s.search} onSubmit={runSearch} aria-label="Find a MOTION retailer" aria-busy={busy}>
      <label className={s.inputWrap}>
        <Pin />
        <span className="sr-only">ZIP code, city, or store name</span>
        <input type="search" placeholder="ZIP code, city, or store name" value={query} onChange={event => setQuery(event.target.value)}
          maxLength={120} aria-describedby={error ? 'store-search-error' : undefined} />
      </label>
      <button className={s.findButton} disabled={busy} type="submit">{status === 'searching' ? 'Searching…' : 'Find stores'}</button>
      <button className={s.locationButton} disabled={busy} type="button" onClick={useMyLocation}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="12" cy="12" r="7" /><circle cx="12" cy="12" r="2" /><path d="M12 1v4m0 14v4M1 12h4m14 0h4" /></svg>
        {status === 'locating' ? 'Locating…' : 'Use my location'}
      </button>
    </form>
    {error && <p className={s.error} id="store-search-error" role="alert">{error}</p>}

    <div className={s.resultBar}>
      <div role="status" aria-live="polite"><strong>{ranked.length} {ranked.length === 1 ? 'retailer' : 'retailers'}</strong><span>{resultsLabel}</span></div>
      {(origin || filter) && <button type="button" onClick={showAll}>Clear search <span aria-hidden="true">×</span></button>}
    </div>

    {farAway && <div className={s.notice}><p>No listed retailers within 50 miles of {origin.label}. The closest is about {Math.round(nearest).toLocaleString()} miles away.</p><Link href="/shop">Get MOTION online</Link></div>}

    <div className={s.grid}>
      <div className={s.results}>
        <div className={s.resultHeading}><h2>{origin ? 'Nearest stores' : 'Find your spot'}</h2><p>Call ahead for flavor availability.</p></div>
        {ranked.length ? <>
          <ul ref={listRef} className={s.list} aria-label="MOTION retailer results">
            {ranked.slice(0, visibleCount).map(({ store, miles }, index) =>
              <StoreCard key={storeKey(store)} store={store} miles={miles} index={index} active={selection?.key === storeKey(store)} onSelect={() => selectFromCard(storeKey(store))} />
            )}
          </ul>
          {visibleCount < ranked.length && <button className={s.moreButton} type="button" onClick={() => setShownCount(visibleCount + 12)}>Show more stores <span aria-hidden="true">+</span></button>}
        </> : <div className={s.empty}>
          <Pin /><h3>No matching retailers yet.</h3><p>Try a nearby city or enter your ZIP code to find the closest listed stores.</p>
          <button type="button" onClick={showAll}>See all retailers</button>
          <Link href="/shop">Or shop MOTION online</Link>
        </div>}
        <p className={s.distanceNote}>Map pins are approximate. Directions use the store’s street address.{origin && ' Distances are straight-line estimates.'}</p>
      </div>
      <div className={s.mapColumn} ref={mapColumnRef}>
        <div className={s.mapToolbar}><span><i aria-hidden="true" />MOTION retailers</span><button type="button" onClick={resetView}>Show results</button></div>
        <StoreMap stores={mapStores} origin={origin} selection={selection} onSelect={selectStore} viewRevision={viewRevision} />
        <p className={s.mapHint}>Tap a pin to find your store. Tap a number to explore the area.</p>
      </div>
    </div>
  </div>
}

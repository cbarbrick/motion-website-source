'use client'

import { useEffect, useRef, useState } from 'react'
import 'leaflet/dist/leaflet.css'
import L from 'leaflet'
import { fullAddress, directionsUrl, type Store } from '@/lib/stores'
import { storeKey, type StoreOrigin } from '@/lib/store-locator'
import s from './StoreLocator.module.css'

interface Props {
  stores: Store[]
  origin: StoreOrigin | null
  selection: { key: string; revision: number } | null
  onSelect: (key: string) => void
  viewRevision: number
}

const tileUrl = process.env.NEXT_PUBLIC_MAP_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const attribution = process.env.NEXT_PUBLIC_MAP_ATTRIBUTION || '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>'
const pinSvg = '<svg viewBox="0 0 24 30" width="24" height="30" aria-hidden="true"><path d="M12 29S1 18 1 12a11 11 0 1 1 22 0c0 6-11 17-11 17Z" fill="currentColor"/><path d="m10 7-3 10h3l3-10h-3Zm5 0-3 10h3l3-10h-3Z" fill="#07131c"/></svg>'
const pinIcon = (selected = false) => L.divIcon({ className: `${s.pin} ${selected ? s.selectedPin : ''}`, html: pinSvg, iconSize: [36, 44], iconAnchor: [18, 40], popupAnchor: [0, -38] })

function labelMarker(marker: L.Marker, label: string) {
  const element = marker.getElement()
  element?.setAttribute('aria-label', label)
  // Leaflet handles Enter; also support Space for its button-role markers.
  element?.addEventListener('keydown', event => {
    if (event.key === ' ') { event.preventDefault(); marker.fire('click') }
  })
  return marker
}

// Text nodes prevent retailer names/addresses from being interpreted as HTML.
function popupContent(store: Store) {
  const content = document.createElement('div')
  content.className = s.popupContent
  const title = document.createElement('strong')
  title.textContent = store.name
  const address = document.createElement('p')
  address.textContent = fullAddress(store)
  const directions = document.createElement('a')
  directions.href = directionsUrl(store)
  directions.target = '_blank'
  directions.rel = 'noopener noreferrer'
  directions.textContent = 'Get directions'
  content.append(title, address, directions)
  return content
}

export default function StoreMap({ stores, origin, selection, onSelect, viewRevision }: Props) {
  const elementRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const tilesRef = useRef<L.TileLayer | null>(null)
  const [tileError, setTileError] = useState(false)

  useEffect(() => {
    if (!elementRef.current) return
    const element = elementRef.current
    const map = L.map(element, {
      scrollWheelZoom: false, zoomControl: false, minZoom: 3, maxZoom: 19,
      zoomAnimation: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    }).setView([42.7, -89.5], 5)
    mapRef.current = map
    L.control.zoom({ position: 'bottomright' }).addTo(map)
    const tiles = L.tileLayer(tileUrl, { attribution, maxZoom: 19, keepBuffer: 1 })
    tilesRef.current = tiles
    let failed = false
    let loadingTimer: ReturnType<typeof setTimeout> | undefined
    tiles.on('loading', () => {
      failed = false
      clearTimeout(loadingTimer)
      loadingTimer = setTimeout(() => setTileError(true), 12000)
    })
    tiles.on('tileerror', () => { failed = true; setTileError(true) })
    tiles.on('load', () => { clearTimeout(loadingTimer); setTileError(failed) })
    tiles.addTo(map)
    const resize = new ResizeObserver(() => map.invalidateSize({ pan: false }))
    resize.observe(element)
    return () => {
      clearTimeout(loadingTimer)
      resize.disconnect()
      map.remove()
      mapRef.current = null
      tilesRef.current = null
    }
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const nearby = origin ? stores.slice(0, 3) : stores
    const points: L.LatLngTuple[] = nearby.map(store => [store.lat, store.lng])
    if (origin) points.push([origin.lat, origin.lng])
    if (points.length) map.fitBounds(L.latLngBounds(points), { padding: [48, 48], maxZoom: 12, animate: false })
  }, [stores, origin, viewRevision])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const layer = L.layerGroup().addTo(map)
    const drawMarkers = () => {
      layer.clearLayers()
      // Group nearby pins in screen space so the overview stays legible.
      // At street zoom, a grouped popup exposes stores sharing coordinates.
      const groups: { point: L.Point; stores: Store[] }[] = []
      const visibleBounds = map.getBounds().pad(.1)
      stores.filter(store => visibleBounds.contains([store.lat, store.lng])).forEach(store => {
        const point = map.latLngToLayerPoint([store.lat, store.lng])
        groups.push({ point, stores: [store] })
      })
      // Merge until group centers no longer overlap, including dense regional overviews.
      let merged = true
      while (merged) {
        merged = false
        for (let i = 0; i < groups.length && !merged; i++) {
          for (let j = i + 1; j < groups.length; j++) {
            if (groups[i].point.distanceTo(groups[j].point) >= 62) continue
            const a = groups[i], b = groups[j]
            a.point = a.point.multiplyBy(a.stores.length).add(b.point.multiplyBy(b.stores.length)).divideBy(a.stores.length + b.stores.length)
            a.stores.push(...b.stores)
            groups.splice(j, 1)
            merged = true
            break
          }
        }
      }
      groups.forEach(group => {
        if (group.stores.length === 1) {
          const store = group.stores[0]
          labelMarker(L.marker([store.lat, store.lng], {
            icon: pinIcon(), title: `${store.name}, ${store.city}`, alt: `${store.name}, ${store.city}`,
            keyboard: true,
          }).on('click', () => onSelect(storeKey(store))).addTo(layer), `${store.name}, ${store.city}`)
          return
        }
        const bounds = L.latLngBounds(group.stores.map(store => [store.lat, store.lng] as L.LatLngTuple))
        const marker = labelMarker(L.marker(map.layerPointToLatLng(group.point), {
          icon: L.divIcon({ className: s.cluster, html: `<span>${group.stores.length}</span>`, iconSize: [44, 44] }),
          title: `Explore ${group.stores.length} retailers`, alt: `Explore ${group.stores.length} retailers`, keyboard: true,
        }).addTo(layer), `Explore ${group.stores.length} retailers`)
        marker.on('click', () => {
          if (map.getZoom() < 16 && !bounds.getNorthEast().equals(bounds.getSouthWest())) {
            map.fitBounds(bounds, { padding: [60, 60], maxZoom: Math.min(map.getZoom() + 3, 17), animate: false })
          } else {
            const content = document.createElement('div')
            content.className = s.clusterChoices
            group.stores.forEach(store => {
              const button = document.createElement('button')
              button.type = 'button'
              button.textContent = `${store.name} · ${store.street}`
              button.addEventListener('click', () => onSelect(storeKey(store)))
              content.append(button)
            })
            marker.bindPopup(content, { maxWidth: 280, autoPan: false }).openPopup()
          }
        })
      })
    }
    drawMarkers()
    map.on('moveend', drawMarkers)
    return () => { map.off('moveend', drawMarkers); layer.remove() }
  }, [stores, onSelect])

  useEffect(() => {
    if (!origin || !mapRef.current) return
    const marker = L.circleMarker([origin.lat, origin.lng], { radius: 7, color: '#fff', weight: 3, fillColor: '#efb94d', fillOpacity: 1 })
      .addTo(mapRef.current).bindTooltip(origin.label === 'your location' ? 'Your location' : 'ZIP code area')
    return () => { marker.remove() }
  }, [origin])

  useEffect(() => {
    const map = mapRef.current
    const store = selection && stores.find(store => storeKey(store) === selection.key)
    if (!map || !store) { map?.closePopup(); return }
    map.setView([store.lat, store.lng], Math.max(map.getZoom(), 14), { animate: false })
    const marker = labelMarker(L.marker([store.lat, store.lng], {
      icon: pinIcon(true), zIndexOffset: 1000, title: `${store.name}, selected`, keyboard: true,
    }).addTo(map).bindPopup(popupContent(store), { maxWidth: 260, autoPanPadding: [30, 30] }).openPopup(), `${store.name}, selected`)
    return () => { marker.remove() }
  }, [selection, stores])

  return <div className={s.mapFrame}>
    <div ref={elementRef} className={s.map} role="region" aria-label="Interactive MOTION retailer map" />
    {tileError && <div className={s.mapError} role="status"><span>Map tiles couldn’t load. Store details and directions are still available.</span><button type="button" onClick={() => { setTileError(false); tilesRef.current?.redraw() }}>Retry map</button></div>}
  </div>
}

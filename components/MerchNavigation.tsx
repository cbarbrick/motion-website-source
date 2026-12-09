'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, type ReactNode } from 'react'

const BOOKMARK_KEY = 'motion:merch-position:v1'
const RETURN_KEY = 'motion:merch-return:v1'
const HISTORY_KEY = 'motionMerchPosition'

type Position = { url: string; x: number; y: number }
type LinkProps = { href: string; className?: string; children: ReactNode }

function currentUrl() {
  return window.location.pathname + window.location.search + window.location.hash
}

function withoutHash(url: string) {
  return url.split('#')[0]
}

function validPosition(value: unknown): Position | null {
  if (!value || typeof value !== 'object') return null
  const position = value as Partial<Position>
  if (typeof position.url !== 'string' || typeof position.x !== 'number' || typeof position.y !== 'number'
    || !Number.isFinite(position.x) || !Number.isFinite(position.y) || position.x < 0 || position.y < 0) return null
  try {
    const url = new URL(position.url, window.location.origin)
    if (url.origin !== window.location.origin || url.pathname !== '/swag') return null
    return { url: url.pathname + url.search + url.hash, x: position.x, y: position.y }
  } catch {
    return null
  }
}

function readPosition(key: string) {
  try {
    return validPosition(JSON.parse(sessionStorage.getItem(key) ?? 'null'))
  } catch {
    return null
  }
}

function rememberHistory(position: Position) {
  // Preserve Next.js's own router state on this specific history entry.
  window.history.replaceState({ ...window.history.state, [HISTORY_KEY]: position }, '', position.url)
}

export function MerchProductLink({ href, className, children }: LinkProps) {
  return <Link href={href} className={className} onNavigate={() => {
    if (window.location.pathname !== '/swag') return
    const position = { url: currentUrl(), x: window.scrollX, y: window.scrollY }
    rememberHistory(position)
    try {
      sessionStorage.setItem(BOOKMARK_KEY, JSON.stringify(position))
    } catch {
      // Browser Back still has the history entry if storage is unavailable.
    }
  }}>{children}</Link>
}

export function MerchBackLink({ href, className, children }: LinkProps) {
  const router = useRouter()
  return <Link href={href} className={className} onNavigate={event => {
    const position = readPosition(BOOKMARK_KEY)
    if (!position) return
    try {
      sessionStorage.setItem(RETURN_KEY, JSON.stringify(position))
    } catch {
      return
    }
    event.preventDefault()
    // Restore the category hash with history.replaceState after rendering, so
    // prefetched routes cannot append it again or jump to the section heading.
    router.push(withoutHash(position.url), { scroll: false })
  }}>{children}</Link>
}

export function MerchScrollRestoration() {
  useEffect(() => {
    const pending = readPosition(RETURN_KEY)
    const position = pending && withoutHash(pending.url) === withoutHash(currentUrl())
      ? pending
      : validPosition(window.history.state?.[HISTORY_KEY])
    if (!position || withoutHash(position.url) !== withoutHash(currentUrl())) return

    rememberHistory(position)
    try {
      sessionStorage.removeItem(RETURN_KEY)
    } catch {
      // History restoration does not depend on browser storage.
    }
    // Run after the collection has mounted and the router has handled navigation.
    // Instant scrolling also avoids the site's smooth-scroll animation on return.
    const frame = requestAnimationFrame(() => {
      window.scrollTo({ left: position.x, top: position.y, behavior: 'instant' })
    })
    return () => cancelAnimationFrame(frame)
  }, [])

  return null
}

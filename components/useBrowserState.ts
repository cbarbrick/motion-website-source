'use client'

import { useState, useSyncExternalStore } from 'react'

const subscribeHydration = () => () => {}
const clientSnapshot = () => true
const serverSnapshot = () => false

export function useHydrated() {
  return useSyncExternalStore(subscribeHydration, clientSnapshot, serverSnapshot)
}

const preferenceEvent = 'motion:preference-updated'
function subscribePreference(notify: () => void) {
  window.addEventListener('storage', notify)
  window.addEventListener(preferenceEvent, notify)
  return () => {
    window.removeEventListener('storage', notify)
    window.removeEventListener(preferenceEvent, notify)
  }
}

export function useRailPreference(key: string, defaultOpen: boolean) {
  const [fallback, setFallback] = useState(defaultOpen)
  const open = useSyncExternalStore(subscribePreference, () => {
    try {
      const saved = localStorage.getItem(key)
      return saved === null ? fallback : saved === 'open'
    } catch { return fallback }
  }, () => defaultOpen)
  const toggle = () => {
    setFallback(!open)
    try { localStorage.setItem(key, open ? 'closed' : 'open') } catch { /* keep the in-memory preference */ }
    window.dispatchEvent(new Event(preferenceEvent))
  }
  return [open, toggle] as const
}

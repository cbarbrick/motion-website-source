'use client'

import { useLayoutEffect } from 'react'
import { startClarity, stopClarity } from '@/lib/clarity'

const CLARITY_ID = process.env.NEXT_PUBLIC_CLARITY_PROJECT_ID || ''

export default function MicrosoftClarity() {
  useLayoutEffect(() => {
    try { startClarity(CLARITY_ID, window.location.pathname) } catch { /* Optional analytics. */ }
    return () => { try { stopClarity() } catch { /* Blocked vendor scripts must not break navigation. */ } }
  }, [])
  return null
}

'use client'
import { useState } from 'react'

export default function PartnerLogout() {
  const [busy, setBusy] = useState(false)
  const signOut = async () => {
    setBusy(true)
    try {
      await fetch('/api/affiliate/logout', { method: 'POST' })
    } finally {
      window.location.href = '/partners/login'
    }
  }
  return (
    <p className="partner-alt">
      <button type="button" className="partner-link" onClick={signOut} disabled={busy}>
        {busy ? 'Signing out…' : 'Sign out'}
      </button>
    </p>
  )
}

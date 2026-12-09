'use client'

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import type { GiveawaySummary } from '@/lib/viralsweep'
import type { PurchaseEntryEstimate } from '@/lib/purchase-entry-estimate'
import { fetchSupportJson } from '@/lib/support-client'
import SupportEmailVerification from './SupportEmailVerification'
import PurchaseEntryResults from './PurchaseEntryResults'

type SessionChange = { source: string; signedIn: boolean }
const SESSION_EVENT = 'motion:support-session-change'

export default function EntryLookup() {
  const id = useId()
  const [summary, setSummary] = useState<GiveawaySummary | null>(null)
  const [purchaseEstimate, setPurchaseEstimate] = useState<PurchaseEntryEstimate | null>(null)
  const [signedIn, setSignedIn] = useState(false)
  const [accountLabel, setAccountLabel] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const pending = useRef(false)
  const activeLoad = useRef<AbortController | null>(null)
  const loadVersion = useRef(0)
  const activeAuth = useRef<AbortController | null>(null)
  const authVersion = useRef(0)
  const heading = useRef<HTMLHeadingElement>(null)
  const nextFocus = useRef<'heading' | null>(null)

  const cancelLoad = useCallback(() => {
    loadVersion.current += 1
    activeLoad.current?.abort()
    activeLoad.current = null
  }, [])

  const load = useCallback(async () => {
    cancelLoad()
    const version = loadVersion.current
    const controller = new AbortController()
    activeLoad.current = controller
    const current = () => version === loadVersion.current && !controller.signal.aborted
    try {
      const { response, data } = await fetchSupportJson('/api/support/entries', { signal: controller.signal }, { timeoutMs: 65_000 })
      if (!current()) return
      if (response.status === 401) { setSignedIn(false); setAccountLabel(''); setSummary(null); setPurchaseEstimate(null); return }
      if (typeof data.accountLabel === 'string') setAccountLabel(data.accountLabel)
      if (data.authenticated === true) setSignedIn(true)
      if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'We couldn’t load your entries. Please try again.')
      const result = data.summary as GiveawaySummary | undefined
      const estimate = data.purchaseEstimate as PurchaseEntryEstimate | undefined
      if (data.ok !== true || !result || result.source !== 'viralsweep' || !['available', 'not_found', 'unavailable', 'not_configured'].includes(result.status)) throw new Error('We couldn’t load your entries. Please try again.')
      setSignedIn(true)
      setSummary(result)
      setPurchaseEstimate(estimate?.source === 'shopify' ? estimate : null)
    } catch (e) {
      if (!current()) return
      setError(e instanceof Error ? e.message : 'Entry lookup is temporarily unavailable.')
    } finally {
      if (current()) { activeLoad.current = null; setLoading(false) }
    }
  }, [cancelLoad])

  const refresh = useCallback(() => {
    setLoading(true)
    setError('')
    setSummary(null)
    setPurchaseEstimate(null)
    return load()
  }, [load])

  useEffect(() => {
    let mounted = true
    const sessionChanged = (event: Event) => {
      const detail = (event as CustomEvent<SessionChange>).detail
      if (!detail || detail.source === id) return
      cancelLoad()
      authVersion.current += 1
      activeAuth.current?.abort()
      activeAuth.current = null
      pending.current = false
      setBusy(false); setError(''); setMessage('')
      setSummary(null); setPurchaseEstimate(null); setAccountLabel('')
      nextFocus.current = detail.signedIn ? 'heading' : null
      setSignedIn(detail.signedIn)
      if (detail.signedIn) void refresh()
      else setLoading(false)
    }
    window.addEventListener(SESSION_EVENT, sessionChanged)
    // Defer the initial request so Strict Mode's setup/cleanup pass cannot
    // start an obsolete lookup; all later requests are driven by user events.
    queueMicrotask(() => {
      if (!mounted) return
      void load()
    })
    return () => {
      mounted = false
      window.removeEventListener(SESSION_EVENT, sessionChanged)
      cancelLoad()
      authVersion.current += 1
      activeAuth.current?.abort()
    }
  }, [cancelLoad, id, load, refresh])

  useEffect(() => {
    if (busy || loading || !nextFocus.current) return
    const target = heading.current
    // A request can finish after the support dialog has been dismissed.
    if (!target || target.closest('dialog:not([open])')) return
    target.focus()
    nextFocus.current = null
  }, [busy, loading, signedIn])

  function announceSession(signedIn: boolean) {
    window.dispatchEvent(new CustomEvent<SessionChange>(SESSION_EVENT, { detail: { source: id, signedIn } }))
  }

  async function logout() {
    if (pending.current) return
    pending.current = true; setBusy(true); setError('')
    cancelLoad()
    setLoading(false); setSummary(null); setPurchaseEstimate(null)
    const version = ++authVersion.current
    const controller = new AbortController()
    activeAuth.current = controller
    try {
      const { response, data } = await fetchSupportJson('/api/support/auth/logout', { method: 'POST', signal: controller.signal })
      if (version !== authVersion.current || controller.signal.aborted) return
      if (!response.ok || data.ok !== true) throw new Error('Couldn’t clear this entry session. Please try again.')
      setSummary(null); setSignedIn(false); setAccountLabel(''); setMessage('Your verification session has been cleared.')
      nextFocus.current = 'heading'
      announceSession(false)
    } catch (e) {
      if (version === authVersion.current && !controller.signal.aborted) setError((e as Error).message)
    } finally {
      if (version === authVersion.current) { activeAuth.current = null; pending.current = false; setBusy(false) }
    }
  }

  return (
    <div className="entry-lookup" aria-busy={loading || busy}>
      <div className="entry-lookup-heading"><h2 ref={heading} tabIndex={-1}>Every entry, in one place.</h2></div>
      {loading && <p className="support-note" role="status">{signedIn ? 'Loading your purchase estimate and recorded giveaway entries…' : 'Checking your secure session and giveaway entries…'}</p>}
      {error && <p className="support-feedback support-feedback-error" role="alert">{error}</p>}
      {message && <p className="support-feedback" role="status">{message}</p>}
      {!signedIn && !loading && <SupportEmailVerification />}
      {signedIn && accountLabel && <p className="support-note">Verified email: <strong>{accountLabel}</strong></p>}
      {signedIn && purchaseEstimate?.status === 'available' && <PurchaseEntryResults estimate={purchaseEstimate} />}
      {signedIn && !loading && purchaseEstimate && purchaseEstimate.status !== 'available' && <p className="support-feedback">Your purchase entry estimate is temporarily unavailable. Contact the team with your order number if you need help checking it.</p>}
      {signedIn && summary?.status === 'available' && <details className="entry-recorded-details" open={purchaseEstimate?.status !== 'available'}><summary>Recorded giveaway entries</summary><EntryResults summary={summary} /></details>}
      {signedIn && summary?.status === 'not_found' && <p className="support-note">A recorded giveaway balance is not available for this email yet. This does not mean you have no orders or no estimated purchase entries.</p>}
      {signedIn && <div className="entry-tools"><button type="button" className="support-text-button" disabled={busy || loading} onClick={() => void refresh()}>Refresh entries</button><button type="button" className="support-text-button" disabled={busy} onClick={() => void logout()}>Sign out</button></div>}
      <EntryRequirements />
    </div>
  )
}


function EntryResults({ summary }: { summary: Extract<GiveawaySummary, { status: 'available' }> }) {
  return <>
    <div className="entry-metrics">
      <div><span>Your recorded entries</span><strong>{summary.entries.toLocaleString()}</strong><small>Reported by ViralSweep</small></div>
      <div><span>Estimated chance of winning</span><strong className={summary.winChancePercent === null ? 'entry-unavailable' : undefined}>{summary.winChancePercent === null ? 'Not available' : `${summary.winChancePercent.toLocaleString(undefined, { maximumSignificantDigits: 4 })}%`}</strong><small>{summary.totalRecordedEntries === null ? 'Recorded total temporarily unavailable' : `Of ${summary.totalRecordedEntries.toLocaleString()} total recorded entries`}</small></div>
    </div>
    {summary.winChancePercent !== null && <p className="entry-formula">{summary.entries.toLocaleString()} your entries ÷ {summary.totalRecordedEntries?.toLocaleString()} total entries × 100</p>}
    <p className="support-note">{summary.winChancePercent === null ? (summary.oddsUnavailableReason === 'empty_pool' ? 'The recorded pool currently totals zero, so a winning percentage cannot be calculated yet.' : 'Your entry count is available, but we couldn’t load the complete recorded total. Please try again shortly for your estimate.') : 'Based on entries currently recorded in this ViralSweep giveaway, assuming each entry has an equal chance at the one grand prize. Includes free and bonus entries already recorded. Final odds can change as entries are added, mailed free entries are processed, or eligibility is reviewed.'}</p>
    <p className="entry-timestamp">Records as of {new Date(summary.updatedAt).toLocaleString()}. Updates may take up to 5 minutes to appear. This is an estimate, not final drawing odds.</p>
  </>
}

function EntryRequirements() {
  return <>
    <div className="entry-requirements">
    <h3>Required for your entries to count</h3>
    <ol>
      <li><strong>Sign up at <a href="https://www.stevewilldoit.com" target="_blank" rel="noopener noreferrer">stevewilldoit.com</a></strong>. Use the same email as your order.</li>
      <li><strong>Follow</strong> <a href="https://www.instagram.com/motionpouches/" target="_blank" rel="noopener noreferrer">@motionpouches</a>, <a href="https://www.instagram.com/Davidleesaylor/" target="_blank" rel="noopener noreferrer">@Davidleesaylor</a> and <a href="https://www.instagram.com/Stevewilldoit/" target="_blank" rel="noopener noreferrer">@Stevewilldoit</a>.</li>
    </ol>
    </div>
    <p className="support-note support-fine">No purchase necessary. <a href="/win/rules" target="_blank" rel="noopener noreferrer">Official rules &amp; free entry</a>. Need help? <a href="/support#contact">Contact the team</a>.</p>
  </>
}

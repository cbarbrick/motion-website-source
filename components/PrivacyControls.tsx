'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { usePathname } from 'next/navigation'
import { Analytics } from '@vercel/analytics/next'
import { CONSENT_EVENT, globalPrivacyControl, hasConsent, parsePrivacy, privacyPermissions, privacyRegionSnapshot, privacySnapshot, privatePath, savePrivacy, startPrivacyRegion } from '@/lib/privacy'
import GoogleAnalytics from './GoogleAnalytics'
import GoogleAds from './GoogleAds'
import MicrosoftClarity from './MicrosoftClarity'
import MetaPixel from './MetaPixel'
import SnapPixel from './SnapPixel'
import KlaviyoTracking from './KlaviyoTracking'
import s from './PrivacyControls.module.css'

const subscribe = (listener: () => void) => {
  window.addEventListener(CONSENT_EVENT, listener)
  window.addEventListener('focus', listener)
  window.addEventListener('pageshow', listener)
  return () => {
    window.removeEventListener(CONSENT_EVENT, listener)
    window.removeEventListener('focus', listener)
    window.removeEventListener('pageshow', listener)
  }
}
const serverSnapshot = () => '__server__'
const serverRegion = () => 'pending' as const
const serverGpc = () => false
export function CookieSettingsButton({ label = 'Cookie settings' }: { label?: string }) {
  return <button type="button" className="cookie-settings-button" onClick={() => window.dispatchEvent(new Event('motion:privacy-open'))}>{label}</button>
}
export default function PrivacyControls({ deferBanner = false }: { deferBanner?: boolean }) {
  const raw = useSyncExternalStore(subscribe, privacySnapshot, serverSnapshot)
  const choice = parsePrivacy(raw)
  const region = useSyncExternalStore(subscribe, privacyRegionSnapshot, serverRegion)
  const gpc = useSyncExternalStore(subscribe, globalPrivacyControl, serverGpc)
  const permissions = privacyPermissions(choice, region, gpc)
  const marketingWasAllowed = useRef(false)
  const pathname = usePathname()
  const [settings, setSettings] = useState(false)
  const [analytics, setAnalytics] = useState(false)
  const [marketing, setMarketing] = useState(false)
  const ready = raw !== '__server__'
  useEffect(startPrivacyRegion, [])
  useEffect(() => {
    const newlyBlockedBySignal = marketingWasAllowed.current && gpc
    marketingWasAllowed.current = permissions.marketing
    if (newlyBlockedBySignal) window.location.reload()
  }, [gpc, permissions.marketing])
  useEffect(() => {
    // Hydrate consent only in the browser; no optional scripts render on the server.
    const show = () => {
      setAnalytics(hasConsent('analytics'))
      setMarketing(hasConsent('marketing'))
      setSettings(true)
    }
    window.addEventListener('motion:privacy-open', show)
    return () => window.removeEventListener('motion:privacy-open', show)
  }, [])
  const save = (a: boolean, m: boolean) => { savePrivacy(a, m); setSettings(false) }
  const restricted = privatePath(pathname)
  const visible = ready && (settings || (region !== 'pending' && !choice && !deferBanner))
  return <>
    {!restricted && permissions.analytics && <><GoogleAnalytics /><MicrosoftClarity /><Analytics beforeSend={event => {
      const url = new URL(event.url)
      if (!hasConsent('analytics') || privatePath(url.pathname)) return null
      url.search = ''; url.hash = ''
      return { ...event, url: url.toString() }
    }} /></>}
    {!restricted && permissions.marketing && <><MetaPixel /><SnapPixel /><GoogleAds /><KlaviyoTracking /></>}
    {visible && <section className={`${s.banner} ${settings ? s.expanded : ''}`} data-cookie-banner data-cookie-settings-open={settings || undefined} data-privacy-region={region} aria-label="Cookie preferences">
      <div className={s.copy}>
        <h2>Cookies &amp; privacy</h2>
        <p>{region === 'us-opt-out' ? 'We use cookies for analytics and personalized ads. You can opt out anytime.' : 'Allow cookies for analytics and personalized ads? Shopping works either way.'} <a href="/privacy-policy#cookies">Privacy policy</a></p>
        {gpc && <p className={s.signal}>Your privacy signal is on. Marketing tracking stays off.</p>}
      </div>
      {settings && <div className={s.options}>
        <p><strong>Essential</strong><span>Cart, security, and your preferences. Always on.</span></p>
        <label><input type="checkbox" checked={analytics} onChange={e => setAnalytics(e.target.checked)} /><span><strong>Analytics</strong>Help us understand visits, clicks and scrolling through analytics, heatmaps and masked session recordings.</span></label>
        <label><input type="checkbox" checked={marketing && !gpc} disabled={gpc} onChange={e => setMarketing(e.target.checked)} /><span><strong>Marketing</strong>Personalized ads and campaign measurement. Turn off to opt out of sale or sharing for targeted advertising.</span></label>
      </div>}
      <div className={s.actions}>
        <button type="button" className={s.reject} onClick={() => save(false, false)}>Reject cookies</button>
        <button type="button" className={s.accept} onClick={() => save(true, true)}>Accept cookies</button>
        <button type="button" className={s.settings} onClick={() => {
          if (settings) save(analytics, marketing)
          else { setAnalytics(permissions.analytics); setMarketing(permissions.marketing); setSettings(true) }
        }}>{settings ? 'Save choices' : 'Settings'}</button>
      </div>
    </section>}
  </>
}

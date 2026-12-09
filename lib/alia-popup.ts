import { CONSENT_EVENT, hasExplicitConsent, privatePath } from './privacy'

// Alia's own all-visitor consent settings stay independent of regional website
// permissions. Never report a US default allowance as an explicit Alia opt-in.
export const ALIA_POPUP_READY = process.env.NEXT_PUBLIC_ALIA_POPUP_READY === 'true'
export const ALIA_EMBED_URL = 'https://backend.alia-prod.com/public/embed.js?shop=xj6z14-1c.myshopify.com'
export const ALIA_SCRIPT_ID = 'motion-alia-popup'
export const ALIA_PROMPT_SESSION = 'motion_alia_prompt_v1'
export const ALIA_FALLBACK_MS = 12000
export type AliaPromptPhase = 'waiting' | 'open' | 'ready'

type AliaMessage = { type: 'close' | 'enableAnalyticsTracking' }
declare global {
  interface Window { alia?: { push: (message: AliaMessage) => unknown } }
}

export function canShowAliaPopup(pathname: string) {
  return !privatePath(pathname) && (
    ['/', '/shop', '/science', '/athletes', '/capsules', '/swag', '/win'].includes(pathname)
    || pathname.startsWith('/swag/')
  )
}

function send(message: AliaMessage) {
  try {
    const sdk = window.alia ?? (window.alia = [] as AliaMessage[])
    sdk.push(message)
  } catch { /* A blocked vendor must not break privacy controls or shopping. */ }
}

export function closeAliaPopup() { send({ type: 'close' }) }

/** Listen before inserting the embed, so even a cached SDK cannot beat us. */
export function observeAliaPopup(onPhase: (phase: AliaPromptPhase) => void) {
  let disposed = false
  let open = false
  let analyticsEnabled = false
  const markComplete = () => {
    try { sessionStorage.setItem(ALIA_PROMPT_SESSION, '1') } catch { /* session-only UI preference */ }
  }
  const release = () => {
    clearTimeout(timer)
    open = false
    delete document.documentElement.dataset.motionAliaOpen
    markComplete()
    if (!disposed) onPhase('ready')
  }
  const viewed = () => {
    // Don't cover an active shopping/help dialog with a delayed vendor popup.
    if (document.querySelector('dialog[open], [data-cookie-settings-open]')) {
      closeAliaPopup()
      release()
      return
    }
    clearTimeout(timer)
    open = true
    document.documentElement.dataset.motionAliaOpen = 'true'
    onPhase('open')
  }
  const closed = () => { if (open) release() }
  const showSettings = () => { closeAliaPopup(); release() }
  const syncConsent = () => {
    // For Alia's custom marketing consent expression. Signing up never sets it.
    document.documentElement.dataset.motionMarketingConsent = String(hasExplicitConsent('marketing'))
    if (hasExplicitConsent('analytics') && !analyticsEnabled) {
      analyticsEnabled = true
      send({ type: 'enableAnalyticsTracking' })
    }
  }
  document.addEventListener('alia:popupView', viewed)
  document.addEventListener('alia:popupClose', closed)
  window.addEventListener('motion:privacy-open', showSettings)
  window.addEventListener(CONSENT_EVENT, syncConsent)
  // An error, an excluded/returning visitor, or an ad blocker must never leave
  // cookie choices hidden forever. This deadline does not dismiss an open form.
  window.addEventListener('motion:alia-error', release)
  let attempted = false
  try { attempted = sessionStorage.getItem(ALIA_PROMPT_SESSION) === '1' } catch { /* use timer */ }
  const timer = setTimeout(release, attempted ? 0 : ALIA_FALLBACK_MS)
  syncConsent()
  return () => {
    disposed = true
    clearTimeout(timer)
    document.removeEventListener('alia:popupView', viewed)
    document.removeEventListener('alia:popupClose', closed)
    window.removeEventListener('motion:privacy-open', showSettings)
    window.removeEventListener(CONSENT_EVENT, syncConsent)
    window.removeEventListener('motion:alia-error', release)
    delete document.documentElement.dataset.motionAliaOpen
    delete document.documentElement.dataset.motionMarketingConsent
  }
}

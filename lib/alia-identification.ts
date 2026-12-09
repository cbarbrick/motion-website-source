import { klIdentify } from './klaviyo'
import { CONSENT_EVENT, globalPrivacyControl, hasConsent, parsePrivacy, privacySnapshot, privatePath } from './privacy'

// Alia's server-side list subscription does not identify this headless browser.
// Keep a successful signup in page memory until a separate tracking choice;
// never persist it or treat email subscription as cookie consent.
export function observeAliaIdentification() {
  let pendingEmail: string | undefined
  let identifiedEmail: string | undefined
  const identify = () => {
    if (!pendingEmail || pendingEmail === identifiedEmail
      || !hasConsent('marketing') || privatePath(window.location.pathname)) return
    if (klIdentify({ email: pendingEmail })) identifiedEmail = pendingEmail
  }
  const signup = (event: Event) => {
    const email = (event as CustomEvent<{ email?: unknown }>).detail?.email
    if (typeof email !== 'string') return
    const normalized = email.trim().toLowerCase()
    if (normalized.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(normalized)) return
    pendingEmail = normalized
    identify()
  }
  const consentChanged = () => {
    if (!hasConsent('marketing')) {
      // An unresolved policy isn't a rejection. Discard the transient email
      // only when the visitor actually declines or a privacy signal blocks it.
      if (globalPrivacyControl() || parsePrivacy(privacySnapshot())?.marketing === false) {
        pendingEmail = undefined
        identifiedEmail = undefined
      }
      return
    }
    identify()
  }
  document.addEventListener('alia:signup', signup)
  window.addEventListener(CONSENT_EVENT, consentChanged)
  return () => {
    pendingEmail = undefined
    identifiedEmail = undefined
    document.removeEventListener('alia:signup', signup)
    window.removeEventListener(CONSENT_EVENT, consentChanged)
  }
}

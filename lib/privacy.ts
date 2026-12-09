export const CONSENT_KEY = 'motion_privacy_v1'
export const CONSENT_EVENT = 'motion:privacy-change'
export const CONSENT_MAX_AGE = 180 * 24 * 60 * 60
const OPT_OUT_MAX_AGE = 400 * 24 * 60 * 60
export type PrivacyChoice = { version: 1; analytics: boolean; marketing: boolean; updated: number }

export type PrivacyRegion = 'pending' | 'us-opt-out' | 'opt-in'

// Browser memory only. Never persist a regional default as an affirmative choice.
let region: PrivacyRegion = 'pending'
let requestGpc = false
const choiceMaxAge = (choice: PrivacyChoice) => !choice.analytics || !choice.marketing ? OPT_OUT_MAX_AGE : CONSENT_MAX_AGE

export function parsePrivacy(raw: string | null, now = Date.now()): PrivacyChoice | null {
  if (!raw) return null
  try {
    const value = JSON.parse(raw)
    if (value.version !== 1 || typeof value.analytics !== 'boolean' || typeof value.marketing !== 'boolean' || !Number.isFinite(value.updated) || value.updated > now || now - value.updated > choiceMaxAge(value) * 1000) return null
    return value
  } catch { return null }
}
export function globalPrivacyControl() {
  return (typeof window !== 'undefined' && requestGpc) || (typeof navigator !== 'undefined' && (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true)
}
export function privacySnapshot(): string {
  if (typeof document === 'undefined') return ''
  const value = document.cookie.split('; ').find(part => part.startsWith(`${CONSENT_KEY}=`))?.slice(CONSENT_KEY.length + 1)
  try { return value ? decodeURIComponent(value) : '' } catch { return '' }
}
export function hasExplicitConsent(category: 'analytics' | 'marketing') {
  if (privacyRegionSnapshot() === 'pending') return false
  if (category === 'marketing' && globalPrivacyControl()) return false
  return parsePrivacy(privacySnapshot())?.[category] === true
}
export function privacyRegionSnapshot(): PrivacyRegion {
  return typeof window === 'undefined' ? 'pending' : region
}
export function setPrivacyRegion(value: PrivacyRegion, gpc = false) {
  if (typeof window === 'undefined') return
  region = value === 'us-opt-out' ? value : 'opt-in'
  requestGpc = gpc === true
  window.dispatchEvent(new Event(CONSENT_EVENT))
}
export function privacyPermissions(choice: PrivacyChoice | null, policy: PrivacyRegion, gpc: boolean) {
  if (policy === 'pending') return { analytics: false, marketing: false }
  return {
    analytics: choice ? choice.analytics : policy === 'us-opt-out',
    marketing: !gpc && (choice ? choice.marketing : policy === 'us-opt-out'),
  }
}
// Existing tracking callers use this effective permission gate. A regional
// allowance is NOT explicit consent; vendor consent records use hasExplicitConsent.
export function hasConsent(category: 'analytics' | 'marketing') {
  return privacyPermissions(parsePrivacy(privacySnapshot()), privacyRegionSnapshot(), globalPrivacyControl())[category]
}
function persistChoice(choice: PrivacyChoice) {
  const remaining = Math.max(0, Math.floor((choice.updated + choiceMaxAge(choice) * 1000 - Date.now()) / 1000))
  document.cookie = `${CONSENT_KEY}=${encodeURIComponent(JSON.stringify(choice))}; Path=/; Max-Age=${remaining}; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`
}
export function startPrivacyRegion() {
  const controller = new AbortController()
  let disposed = false
  const timeout = setTimeout(() => controller.abort(), 5000)
  // Preserve existing opt-outs for at least a year without changing their date.
  const saved = parsePrivacy(privacySnapshot())
  if (saved && (!saved.analytics || !saved.marketing)) persistChoice(saved)
  fetch('/api/privacy-region', { cache: 'no-store', credentials: 'same-origin', signal: controller.signal })
    .then(async response => {
      if (!response.ok) throw new Error('Privacy region unavailable')
      const value = await response.json()
      if (!disposed) setPrivacyRegion(value?.mode === 'us-opt-out' ? 'us-opt-out' : 'opt-in', value?.gpc === true)
    })
    .catch(() => { if (!disposed) setPrivacyRegion('opt-in') })
    .finally(() => clearTimeout(timeout))
  return () => { disposed = true; clearTimeout(timeout); controller.abort() }
}
export function privatePath(path: string) {
  return /^\/(partners(?:-hq)?|giveaway-hq|account|entries|support|checkout)(?:\/|$)/.test(path)
}
export function savePrivacy(analytics: boolean, marketing: boolean) {
  const previous = { analytics: hasConsent('analytics'), marketing: hasConsent('marketing') }
  const next: PrivacyChoice = { version: 1, analytics, marketing: marketing && !globalPrivacyControl(), updated: Date.now() }
  persistChoice(next)
  if (!next.analytics || !next.marketing) {
    const domains = ['', location.hostname, `.${location.hostname}`, `.${location.hostname.split('.').slice(-2).join('.')}`]
    for (const entry of document.cookie.split('; ')) {
      const name = entry.split('=')[0]
      const analyticsCookie = /^(_ga|_gid|_gat|_clck$|_clsk$)/.test(name)
      const marketingCookie = /^(_fbp|_fbc|_gcl_|_scid|_ScCbts|_sctr|__kla_id|_kla_id)/.test(name)
      if ((!next.analytics && analyticsCookie) || (!next.marketing && marketingCookie)) {
        for (const domain of domains) document.cookie = `${name}=; Max-Age=0; Path=/${domain ? `; Domain=${domain}` : ''}`
      }
    }
  }
  window.dispatchEvent(new Event(CONSENT_EVENT))
  // Reload on withdrawal so previously loaded vendor scripts cannot keep running.
  if ((previous?.analytics && !next.analytics) || (previous?.marketing && !next.marketing)) location.reload()
}

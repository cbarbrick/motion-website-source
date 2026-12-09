import { hasConsent, privatePath } from './privacy'

type Gtag = (...args: unknown[]) => void
type AnalyticsWindow = Window & { dataLayer?: unknown[]; gtag?: Gtag }
let configuredId = ''
let lastPage = ''
let adsId = ''
let lastAdsPage = ''
const ADS_GRANTED = { ad_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'granted' }

export function validGoogleId(value = '') { return /^G-[A-Z0-9]+$/.test(value) }
export function validGoogleAdsId(value = '') { return /^AW-\d+$/.test(value) }
export function validClarityId(value = '') { return /^[a-z0-9]{5,30}$/.test(value) }

export function analyticsAllowed(path: string) {
  return typeof window !== 'undefined' && hasConsent('analytics') && !privatePath(path)
}

export function safeReferrer(value: string) {
  try {
    const url = new URL(value)
    return /^https?:$/.test(url.protocol) ? url.origin : ''
  } catch { return '' }
}

export function campaignParameters(search: string) {
  const query = new URLSearchParams(search)
  const parameters: Record<string, string> = {}
  for (const [utm, field] of Object.entries({
    utm_source: 'campaign_source', utm_medium: 'campaign_medium',
    utm_campaign: 'campaign_name', utm_id: 'campaign_id',
    utm_content: 'campaign_content', utm_term: 'campaign_term',
  })) {
    const value = query.get(utm)
    if (value && /^[a-zA-Z0-9 _.-]{1,100}$/.test(value)) parameters[field] = value
  }
  return parameters
}

export function trackingSearch(search: string) {
  const query = new URLSearchParams(search)
  const keep = new URLSearchParams()
  for (const key of ['gclid', 'gbraid', 'wbraid', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_id', 'utm_content', 'utm_term']) {
    const value = query.get(key)
    if (value && /^[a-zA-Z0-9 _.-]{1,200}$/.test(value)) keep.set(key, value)
  }
  const result = keep.toString()
  return result ? `?${result}` : ''
}

export function googlePageView(id: string, path: string) {
  if (!validGoogleId(id) || !analyticsAllowed(path)) return
  const browser = window as AnalyticsWindow
  const flags = window as unknown as Record<string, unknown>
  flags[`ga-disable-${id}`] = false
  browser.dataLayer ??= []
  // Google's gtag command queue consumes Arguments objects, per its install snippet.
  // eslint-disable-next-line prefer-rest-params
  browser.gtag ??= function () { browser.dataLayer!.push(arguments) }
  const gtag = browser.gtag
  const page = {
    page_location: window.location.origin + path + trackingSearch(window.location.search),
    page_title: document.title,
    page_referrer: lastPage || safeReferrer(document.referrer),
  }
  if (configuredId !== id) {
    gtag('consent', 'default', {
      analytics_storage: 'granted', ad_storage: 'denied',
      ad_user_data: 'denied', ad_personalization: 'denied',
    })
    // Google Ads may have started first under marketing consent; keep its grant.
    if (adsId) gtag('consent', 'update', ADS_GRANTED)
    gtag('js', new Date())
    gtag('config', id, {
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      ...campaignParameters(window.location.search),
      ...page,
    })
    configuredId = id
  }
  gtag('set', page)
  if (lastPage !== page.page_location) gtag('event', 'page_view', { ...page, send_to: id })
  lastPage = page.page_location
}

// Google Ads shares the GA4 gtag queue but follows marketing consent, not analytics.
export function googleAdsPageView(id: string, path: string) {
  if (!validGoogleAdsId(id) || typeof window === 'undefined' || !hasConsent('marketing') || privatePath(path)) return
  const browser = window as AnalyticsWindow
  browser.dataLayer ??= []
  // eslint-disable-next-line prefer-rest-params
  browser.gtag ??= function () { browser.dataLayer!.push(arguments) }
  const gtag = browser.gtag
  const page = window.location.origin + path
  if (adsId !== id) {
    gtag('consent', 'update', ADS_GRANTED)
    if (!configuredId) gtag('js', new Date())
    gtag('config', id, { send_page_view: false })
    adsId = id
  }
  if (lastAdsPage !== page) gtag('event', 'page_view', { page_location: page, send_to: id })
  lastAdsPage = page
}

export function stopGoogleAds(id: string) {
  if (typeof window === 'undefined' || !validGoogleAdsId(id) || adsId !== id) return
  ;(window as AnalyticsWindow).gtag?.('consent', 'update', {
    ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
  })
  adsId = ''
  lastAdsPage = ''
}

export function stopGoogleAnalytics(id: string) {
  if (typeof window === 'undefined' || !validGoogleId(id)) return
  ;(window as unknown as Record<string, unknown>)[`ga-disable-${id}`] = true
  lastPage = ''
}

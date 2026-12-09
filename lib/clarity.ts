import { analyticsAllowed, validClarityId } from './web-analytics'

type Clarity = ((...args: unknown[]) => void) & { q?: unknown[][] }
type ClarityWindow = Window & { clarity?: Clarity }
let installed = false
let active = false

export function startClarity(id: string, path: string) {
  if (!validClarityId(id) || !analyticsAllowed(path)) return
  const browser = window as ClarityWindow
  if (!browser.clarity) {
    const queue: Clarity = (...args) => { (queue.q ??= []).push(args) }
    browser.clarity = queue
  }
  // Analytics only; advertising storage remains disabled, including under GPC.
  browser.clarity('consentv2', { analytics_Storage: 'granted', ad_Storage: 'denied' })
  if (!installed) {
    const script = document.createElement('script')
    script.id = 'motion-clarity'
    script.async = true
    script.src = `https://www.clarity.ms/tag/${id}`
    document.head.appendChild(script)
    installed = true
  } else if (!active) {
    browser.clarity('start')
  }
  active = true
}

export function stopClarity() {
  if (typeof window === 'undefined' || !active) return
  // Removing a script tag does not unload it. If still loading, stop is queued.
  ;(window as ClarityWindow).clarity?.('stop')
  active = false
}

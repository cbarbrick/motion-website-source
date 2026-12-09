import 'server-only'
import { supportPreviewOrigin } from '@/lib/support-preview'

const loopback = new Set(['localhost', '127.0.0.1', '[::1]'])

function isConfiguredPreview(request: Request): boolean {
  const preview = supportPreviewOrigin()
  const site = new URL(request.url)
  if (!preview || !loopback.has(site.hostname)) return false
  const origin = request.headers.get('origin')
  if (origin === preview) return true
  // VS Code's tunnel rewrites its own Origin and Host to local HTTP, while
  // Next reconstructs Request.url with the forwarded HTTPS scheme. Accept that
  // exact combination only for the configured tunnel and same-origin fetches.
  return site.protocol === 'https:' && origin === `http://${site.host}`
    && request.headers.get('host')?.toLowerCase() === site.host
    && request.headers.get('sec-fetch-site') === 'same-origin'
    && request.headers.get('x-forwarded-host') === new URL(preview).host
    && request.headers.get('x-forwarded-proto') === 'https'
}

export function supportCookieIsSecure(request: Request): boolean {
  // HTTPS tunnels terminate TLS before forwarding to the local HTTP server.
  return new URL(request.url).protocol === 'https:' || process.env.NODE_ENV === 'production'
    || isConfiguredPreview(request)
}

export function supportJson(body: unknown, status = 200, extraHeaders?: HeadersInit): Response {
  const headers = new Headers(extraHeaders)
  headers.set('Cache-Control', 'no-store, private')
  headers.set('Vary', 'Cookie')
  headers.set('X-Content-Type-Options', 'nosniff')
  return Response.json(body, { status, headers })
}

// These private endpoints are for this site's browser UI. Missing Origin is
// rejected too: neither CORS nor a guessed Referer is an authentication check.
export function requireSupportOrigin(request: Request): Response | null {
  const origin = request.headers.get('origin')
  const site = new URL(request.url)
  let matches = origin === site.origin || isConfiguredPreview(request)
  // Next's local server can normalize Request.url to localhost even when the
  // browser opened 127.0.0.1. Allow only explicit loopback aliases on the same
  // protocol/port, corroborated by the actual Host header. Forwarded host
  // headers cannot authorize aliases outside the configured preview above.
  if (!matches && origin) {
    try {
      const browser = new URL(origin)
      matches = origin === browser.origin
        && loopback.has(site.hostname) && loopback.has(browser.hostname)
        && browser.protocol === site.protocol && browser.port === site.port
        && request.headers.get('host')?.toLowerCase() === browser.host
    } catch { matches = false }
  }
  if (!origin || !matches || request.headers.get('sec-fetch-site') === 'cross-site') {
    return supportJson({ error: 'Please use support from this website.' }, 403)
  }
  return null
}

export function supportClientKey(request: Request): string {
  // Only Vercel's overwritten header is trusted. A direct/local server uses a
  // shared bucket rather than trusting a caller-supplied X-Forwarded-For value.
  return process.env.VERCEL === '1'
    ? (request.headers.get('x-vercel-forwarded-for')?.split(',')[0].trim().slice(0, 100) || 'unknown')
    : 'local'
}

import 'server-only'
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { createLocalJWKSet, EncryptJWT, jwtDecrypt, jwtVerify, type JSONWebKeySet, type JWTPayload } from 'jose'
import { requireSupportOrigin, supportClientKey, supportCookieIsSecure, supportJson } from '@/lib/support-http'
import { consumeSupportRateLimit } from '@/lib/support-rate-limit'
import { clearEmailAuthCookies, getEmailSupportSession } from '@/lib/support-email-auth'

export { consumeSupportRateLimit } from '@/lib/support-rate-limit'
export const SUPPORT_COOKIE = 'motion_urus_support'
const FLOW_COOKIE = 'motion_urus_support_oauth'
const SHOP_ID = '62024319047'
const SHOPIFY_ISSUER = `https://shopify.com/authentication/${SHOP_ID}`
const FLOW_SECONDS = 600
const SESSION_SECONDS = 900
const MAX_RESPONSE_BYTES = 64 * 1024
const returnPath = (value: unknown) => value === 'orders' ? '/support#tracking' : value === 'payments' ? '/support#payments' : '/entries'

export type ShopifySupportConfig = {
  storeDomain: string
  clientId: string
  clientSecret?: string
  callbackUrl: string
  sessionKey: Uint8Array
}

type Discovery = { issuer: string; authorization_endpoint: string; token_endpoint: string; jwks_uri: string }
type Dependencies = { config: ShopifySupportConfig; fetchImpl?: typeof fetch; now?: () => number }
const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const equal = (a: string, b: string) => {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && timingSafeEqual(left, right)
}

function validEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const email = value.trim().toLowerCase()
  return email.length <= 254 && /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(email) && !/[\u0000-\u001f\u007f]/.test(email) ? email : null
}

function configured(): ShopifySupportConfig | null {
  const clientId = process.env.SHOPIFY_CUSTOMER_CLIENT_ID?.trim()
  const callback = process.env.SHOPIFY_CUSTOMER_CALLBACK_URL?.trim()
  const key = process.env.SUPPORT_SESSION_SECRET?.trim()
  const storeDomain = process.env.NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN?.trim() || 'xj6z14-1c.myshopify.com'
  if (!clientId || !/^[a-zA-Z0-9_-]{8,200}$/.test(clientId) || !callback || !key || !/^[a-f0-9]{64}$/i.test(key)) return null
  if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(storeDomain)) return null
  try {
    const url = new URL(callback)
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash
      || ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
      || url.pathname !== '/api/support/auth/callback') return null
    return { storeDomain, clientId, callbackUrl: url.href, sessionKey: Buffer.from(key, 'hex'), clientSecret: process.env.SHOPIFY_CUSTOMER_CLIENT_SECRET?.trim() || undefined }
  } catch { return null }
}

export function supportAuthReady(): boolean { return configured() !== null }

function cookieValue(request: Request, name: string): string | null {
  const matches = (request.headers.get('cookie') || '').split(';').map(part => part.trim()).filter(part => part.startsWith(`${name}=`))
  const value = matches.length === 1 ? matches[0].slice(name.length + 1) : null
  return value && value.length <= 3500 ? value : null
}

function cookie(name: string, value: string, seconds: number, secure = true): string {
  const flow = name === FLOW_COOKIE
  return `${name}=${value}; Path=${flow ? '/api/support/auth' : '/api/support'}; HttpOnly; SameSite=${flow ? 'Lax' : 'Strict'}; Max-Age=${seconds}${secure ? '; Secure' : ''}`
}

function redirect(url: string, cookies: string[]): Response {
  const headers = new Headers({ Location: url, 'Cache-Control': 'no-store, private', 'Referrer-Policy': 'no-referrer' })
  for (const value of cookies) headers.append('Set-Cookie', value)
  return new Response(null, { status: 303, headers })
}

// Tests inject signed Shopify-shaped responses and a clock. No test login is
// accepted by the app, and there is no database, email sender, or fixed code.
export function createShopifySupportAuth({ config, fetchImpl = fetch, now = () => Date.now() }: Dependencies) {
  const origin = new URL(config.callbackUrl).origin
  const cookieIssuer = `${origin}/api/support`
  const seconds = () => Math.floor(now() / 1000)

  async function readJson(url: string, init: RequestInit = {}): Promise<Record<string, unknown>> {
    const response = await fetchImpl(url, { ...init, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8000) })
    if (!response.ok || !response.body) throw new Error('Shopify login unavailable')
    const reader = response.body.getReader()
    let size = 0
    const chunks: Uint8Array[] = []
    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        size += value.byteLength
        if (size > MAX_RESPONSE_BYTES) { await reader.cancel(); throw new Error('Shopify response unavailable') }
        chunks.push(value)
      }
      const result: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'))
      if (!record(result)) throw new Error('Invalid Shopify response')
      return result
    } finally { reader.releaseLock() }
  }

  async function discover(): Promise<Discovery> {
    const data = await readJson(`https://${config.storeDomain}/.well-known/openid-configuration`)
    // This app belongs to MOTION's known shop. Discovery may not substitute a
    // different issuer or send an authorization code/client secret elsewhere.
    if (data.issuer !== SHOPIFY_ISSUER) throw new Error('Unexpected Shopify issuer')
    const endpoints: Record<string, string> = {}
    for (const field of ['authorization_endpoint', 'token_endpoint', 'jwks_uri'] as const) {
      if (typeof data[field] !== 'string') throw new Error('Missing Shopify endpoint')
      const url = new URL(data[field])
      if (url.origin !== 'https://shopify.com' || url.username || url.password || url.hash || url.search
        || !url.pathname.startsWith(`/authentication/${SHOP_ID}/`)) throw new Error('Unexpected Shopify endpoint')
      endpoints[field] = url.href
    }
    return { issuer: SHOPIFY_ISSUER, ...endpoints } as Discovery
  }

  async function seal(payload: JWTPayload, duration: number): Promise<string> {
    const value = await new EncryptJWT(payload).setProtectedHeader({ alg: 'dir', enc: 'A256GCM' })
      .setIssuer(cookieIssuer).setAudience(config.clientId).setIssuedAt(seconds()).setExpirationTime(seconds() + duration).encrypt(config.sessionKey)
    if (value.length > 3500) throw new Error('Session too large')
    return value
  }

  async function unseal(value: string | null, kind: string): Promise<JWTPayload | null> {
    if (!value) return null
    try {
      const { payload } = await jwtDecrypt(value, config.sessionKey, {
        issuer: cookieIssuer, audience: config.clientId, currentDate: new Date(now()),
        keyManagementAlgorithms: ['dir'], contentEncryptionAlgorithms: ['A256GCM'], requiredClaims: ['exp', 'iat'],
      })
      return payload.kind === kind ? payload : null
    } catch { return null }
  }

  function sameOrigin(request: Request): boolean { return new URL(request.url).origin === origin }

  async function login(request: Request): Promise<Response> {
    const denied = requireSupportOrigin(request)
    if (denied) return denied
    if (!sameOrigin(request)) return supportJson({ error: 'Account sign-in needs the approved secure website address. It is not enabled on this local preview.' }, 503)
    const discovery = await discover()
    const state = randomBytes(32).toString('base64url')
    const nonce = randomBytes(32).toString('base64url')
    const verifier = randomBytes(32).toString('base64url')
    const requestedReturn = new URL(request.url).searchParams.get('returnTo')
    const flow = await seal({ kind: 'oauth', state, nonce, verifier, returnTo: requestedReturn === 'orders' || requestedReturn === 'payments' ? requestedReturn : 'entries' }, FLOW_SECONDS)
    const authorization = new URL(discovery.authorization_endpoint)
    authorization.search = new URLSearchParams({
      client_id: config.clientId, response_type: 'code', redirect_uri: config.callbackUrl,
      // Identity only. We neither request order-write access nor retain API tokens.
      scope: 'openid email', state, nonce,
      code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256',
    }).toString()
    return supportJson({ ok: true, url: authorization.href }, 200, { 'Set-Cookie': cookie(FLOW_COOKIE, flow, FLOW_SECONDS) })
  }

  async function callback(request: Request): Promise<Response> {
    const cleared = cookie(FLOW_COOKIE, '', 0)
    const target = new URL('/entries', origin)
    try {
      if (!sameOrigin(request)) throw new Error('Wrong callback origin')
      const params = new URL(request.url).searchParams
      const flow = await unseal(cookieValue(request, FLOW_COOKIE), 'oauth')
      const state = params.get('state')
      const code = params.get('code')
      if (params.has('error') || params.getAll('state').length !== 1 || params.getAll('code').length !== 1
        || !flow || typeof flow.state !== 'string' || typeof flow.nonce !== 'string' || typeof flow.verifier !== 'string'
        || !state || !equal(state, flow.state) || !code || code.length > 2048) throw new Error('Invalid login callback')
      // Only fixed local destinations from the encrypted flow can be used.
      const destination = new URL(returnPath(flow.returnTo), origin)
      target.pathname = destination.pathname
      target.hash = destination.hash
      const discovery = await discover()
      const headers: Record<string, string> = { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json', Origin: origin }
      if (config.clientSecret) headers.Authorization = `Basic ${Buffer.from(`${config.clientId}:${config.clientSecret}`).toString('base64')}`
      const tokens = await readJson(discovery.token_endpoint, {
        method: 'POST', headers,
        body: new URLSearchParams({ grant_type: 'authorization_code', client_id: config.clientId, code, redirect_uri: config.callbackUrl, code_verifier: flow.verifier }).toString(),
      })
      if (typeof tokens.id_token !== 'string' || tokens.id_token.length > 16000) throw new Error('Missing identity token')
      const jwks = await readJson(discovery.jwks_uri)
      if (!Array.isArray(jwks.keys) || !jwks.keys.length || jwks.keys.length > 20) throw new Error('Invalid signing keys')
      const { payload } = await jwtVerify(tokens.id_token, createLocalJWKSet(jwks as unknown as JSONWebKeySet), {
        algorithms: ['RS256'], issuer: SHOPIFY_ISSUER, audience: config.clientId,
        requiredClaims: ['sub', 'exp', 'iat', 'nonce', 'email', 'email_verified'],
        maxTokenAge: '10m', currentDate: new Date(now()), clockTolerance: 5,
      })
      const email = validEmail(payload.email)
      if (!email || payload.email_verified !== true || typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > 256
        || typeof payload.nonce !== 'string' || !equal(payload.nonce, flow.nonce)
        || (payload.azp !== undefined && payload.azp !== config.clientId)
        || (Array.isArray(payload.aud) && payload.aud.length > 1 && payload.azp !== config.clientId)) throw new Error('Unverified identity')
      const lifetime = Math.min(SESSION_SECONDS, Math.floor(payload.exp! - seconds()))
      if (lifetime <= 0) throw new Error('Expired identity')
      const session = await seal({ kind: 'session', sub: payload.sub, email }, lifetime)
      // Discard Shopify access/refresh/ID tokens. Only the verified identity is
      // retained, encrypted in an HttpOnly cookie for at most fifteen minutes.
      return redirect(target.href, [cleared, cookie(SUPPORT_COOKIE, session, lifetime)])
    } catch {
      // No codes, email addresses, credentials, or provider errors in URLs/logs.
      target.searchParams.set('account', 'retry')
      return redirect(target.href, [cleared, cookie(SUPPORT_COOKIE, '', 0)])
    }
  }

  async function sessionEmail(request: Request): Promise<string | null> {
    const payload = await unseal(cookieValue(request, SUPPORT_COOKIE), 'session')
    return payload && typeof payload.sub === 'string' ? validEmail(payload.email) : null
  }

  return { login, callback, sessionEmail }
}

function auth() {
  const config = configured()
  return config ? createShopifySupportAuth({ config }) : null
}

export async function getSupportSessionEmail(request: Request): Promise<string | null> {
  return await getEmailSupportSession(request) ?? await auth()?.sessionEmail(request) ?? null
}

export async function handleSupportLogin(request: Request): Promise<Response> {
  const denied = requireSupportOrigin(request)
  if (denied) return denied
  const service = auth()
  if (!service) return supportJson({ error: 'Motion account sign-in is not connected to support yet. Please use your Shopify account for orders, or contact the team for help with entries.' }, 503)
  if (!await consumeSupportRateLimit(`login:${supportClientKey(request)}`, 20, 60)) {
    return supportJson({ error: 'Please wait a minute before trying to sign in again.' }, 429, { 'Retry-After': '60' })
  }
  try { return await service.login(request) }
  catch { return supportJson({ error: 'Motion account sign-in is temporarily unavailable. Please try again later.' }, 503) }
}

export async function handleSupportCallback(request: Request): Promise<Response> {
  const service = auth()
  if (!service) return supportJson({ error: 'Account sign-in is not configured.' }, 503)
  return service.callback(request)
}

export async function handleSupportLogout(request: Request): Promise<Response> {
  const denied = requireSupportOrigin(request)
  if (denied) return denied
  const response = supportJson({ ok: true })
  clearEmailAuthCookies(request, response)
  const secure = supportCookieIsSecure(request)
  response.headers.append('Set-Cookie', cookie(SUPPORT_COOKIE, '', 0, secure))
  response.headers.append('Set-Cookie', cookie(FLOW_COOKIE, '', 0, secure))
  // Clear this browser's short-lived entry session only. Shopify manages its
  // own account login; no global Shopify logout or token revocation is claimed.
  return response
}

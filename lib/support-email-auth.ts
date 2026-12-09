import 'server-only'
import { createHmac, randomBytes, randomInt } from 'node:crypto'
import { EncryptJWT, jwtDecrypt } from 'jose'
import { getSupportCodeStore, supportCodeStoreConfigured, type SupportCodeStore } from '@/lib/support-code-store'
import { createSupportCodeSender, supportEmailConfig } from '@/lib/support-email'
import { requireSupportOrigin, supportClientKey, supportCookieIsSecure, supportJson } from '@/lib/support-http'

export const EMAIL_SESSION_COOKIE = 'motion_urus_support_email'
const CHALLENGE_COOKIE = 'motion_urus_support_code'
const ISSUER = 'motion-support-email'
const AUDIENCE = 'motion-customer-support'
const CODE_SECONDS = 600
const SESSION_SECONDS = 900
const unavailable = () => supportJson({ error: 'Email verification is not connected yet. Please contact info@motionbrand.com for help with your entries.' }, 503)
const invalid = () => supportJson({ error: 'That code is incorrect, expired, or already used. Check the latest email or request a new code.' }, 400)
const limited = (retryAfter = 60) => supportJson({ error: retryAfter === 3600 ? 'Too many code requests. Please try again in an hour.' : 'Please wait a minute before requesting or trying another code.' }, 429, { 'Retry-After': String(retryAfter) })

function normalizedEmail(input: unknown): string | null {
  if (typeof input !== 'string') return null
  const email = input.trim().toLowerCase()
  return email.length <= 254 && /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(email) && !/[\u0000-\u001f\u007f]/.test(email) ? email : null
}
function cookieValue(request: Request, name: string) {
  const values = (request.headers.get('cookie') || '').split(';').map(x => x.trim()).filter(x => x.startsWith(`${name}=`))
  return values.length === 1 && values[0].length < 3500 ? values[0].slice(name.length + 1) : null
}
function cookie(request: Request, name: string, value: string, age: number) {
  const secure = supportCookieIsSecure(request)
  return `${name}=${value}; Path=${name === CHALLENGE_COOKIE ? '/api/support/auth' : '/api/support'}; HttpOnly; SameSite=Strict; Max-Age=${age}${secure ? '; Secure' : ''}`
}
export function clearEmailAuthCookies(request: Request, response: Response) {
  response.headers.append('Set-Cookie', cookie(request, EMAIL_SESSION_COOKIE, '', 0))
  response.headers.append('Set-Cookie', cookie(request, CHALLENGE_COOKIE, '', 0))
}

async function body(request: Request): Promise<Record<string, unknown> | null> {
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json') || !request.body) return null
  const reader = request.body.getReader()
  const timeout = setTimeout(() => { void reader.cancel() }, 5_000)
  try {
    let text = ''; let bytes = 0
    const decoder = new TextDecoder()
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > 2048) { await reader.cancel(); return null }
      text += decoder.decode(value, { stream: true })
    }
    text += decoder.decode()
    const value = JSON.parse(text)
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? value : null
  } catch { return null }
  finally { clearTimeout(timeout); reader.releaseLock() }
}

type Dependencies = {
  key: Uint8Array
  store: () => Promise<SupportCodeStore>
  send: (email: string, code: string, id: string) => Promise<boolean>
  now?: () => number
}

export function createSupportEmailAuth({ key, store, send, now = Date.now }: Dependencies) {
  const digest = (value: string) => createHmac('sha256', key).update(value).digest('hex')
  const seconds = () => Math.floor(now() / 1000)
  async function seal(claims: Record<string, unknown>, ttl: number) {
    return new EncryptJWT(claims).setProtectedHeader({ alg: 'dir', enc: 'A256GCM' })
      .setIssuer(ISSUER).setAudience(AUDIENCE).setIssuedAt(seconds()).setExpirationTime(seconds() + ttl).encrypt(key)
  }
  async function unseal(value: string | null, kind: string) {
    if (!value) return null
    try {
      const { payload } = await jwtDecrypt(value, key, { issuer: ISSUER, audience: AUDIENCE,
        keyManagementAlgorithms: ['dir'], contentEncryptionAlgorithms: ['A256GCM'], currentDate: new Date(now()) })
      return payload.kind === kind && typeof payload.exp === 'number' && typeof payload.iat === 'number'
        && payload.iat <= seconds() && payload.exp - payload.iat <= (kind === 'session' ? SESSION_SECONDS : CODE_SECONDS) ? payload : null
    } catch { return null }
  }
  async function requestCode(request: Request) {
    const denied = requireSupportOrigin(request)
    if (denied) return denied
    const input = await body(request)
    const email = normalizedEmail(input?.email)
    if (!email) return supportJson({ error: 'Enter a valid email address.' }, 400)
    try {
      const db = await store()
      const time = now()
      const emailHash = digest(`email:${email}`)
      if (!await db.limit(digest('send:global'), 100, 3_600_000, time)
        || !await db.limit(digest(`send:client:${supportClientKey(request)}`), 20, 3_600_000, time)
        || !await db.limit(digest(`send:email:${email}`), 5, 3_600_000, time)) return limited(3600)
      const id = randomBytes(32).toString('hex')
      const code = randomInt(0, 1_000_000).toString().padStart(6, '0')
      if (!await db.reserve({ emailHash, id, codeHash: digest(`code:${id}:${code}`), expires: time + CODE_SECONDS * 1000, now: time })) return limited()
      // Do not query ViralSweep/Shopify until verification; this response cannot
      // disclose whether an address has an entry or an order.
      if (!await send(email, code, id)) return supportJson({ error: 'We couldn’t send a code. Please wait a minute and try again.' }, 503)
      await db.markDelivered(emailHash, id)
      const challenge = await seal({ kind: 'challenge', email, id }, CODE_SECONDS)
      const response = supportJson({ ok: true, expiresIn: CODE_SECONDS, resendAfter: 60 })
      response.headers.append('Set-Cookie', cookie(request, CHALLENGE_COOKIE, challenge, CODE_SECONDS))
      return response
    } catch { return supportJson({ error: 'Email verification is temporarily unavailable. Please try again later.' }, 503) }
  }
  async function verifyCode(request: Request) {
    const denied = requireSupportOrigin(request)
    if (denied) return denied
    const input = await body(request)
    const claims = await unseal(cookieValue(request, CHALLENGE_COOKIE), 'challenge')
    const email = normalizedEmail(claims?.email)
    if (!claims || !email || typeof claims.id !== 'string' || !/^[a-f0-9]{64}$/.test(claims.id)
      || typeof input?.code !== 'string' || !/^\d{6}$/.test(input.code)) return invalid()
    try {
      const db = await store()
      if (!await db.limit(digest(`verify:client:${supportClientKey(request)}`), 60, 60_000, now())) return limited()
      if (!await db.consume(digest(`email:${email}`), claims.id, digest(`code:${claims.id}:${input.code}`), now())) return invalid()
      const token = await seal({ kind: 'session', email }, SESSION_SECONDS)
      const response = supportJson({ ok: true })
      response.headers.append('Set-Cookie', cookie(request, EMAIL_SESSION_COOKIE, token, SESSION_SECONDS))
      response.headers.append('Set-Cookie', cookie(request, CHALLENGE_COOKIE, '', 0))
      return response
    } catch { return supportJson({ error: 'We couldn’t verify your code. Please request a new code.' }, 503) }
  }
  async function sessionEmail(request: Request) {
    const claims = await unseal(cookieValue(request, EMAIL_SESSION_COOKIE), 'session')
    return normalizedEmail(claims?.email)
  }
  return { requestCode, verifyCode, sessionEmail }
}

function encryptionKey() {
  const value = process.env.SUPPORT_SESSION_SECRET?.trim()
  return value && /^[a-f0-9]{64}$/i.test(value) ? Buffer.from(value, 'hex') : null
}
function service() {
  const key = encryptionKey()
  const email = supportEmailConfig()
  if (!key || !email || !supportCodeStoreConfigured()) return null
  return createSupportEmailAuth({ key, store: getSupportCodeStore, send: createSupportCodeSender(email) })
}
export async function handleEmailCodeRequest(request: Request) {
  return requireSupportOrigin(request) || (service()?.requestCode(request) ?? unavailable())
}
export async function handleEmailCodeVerify(request: Request) {
  return requireSupportOrigin(request) || (service()?.verifyCode(request) ?? unavailable())
}
export async function getEmailSupportSession(request: Request) {
  const key = encryptionKey()
  if (!key || !supportCodeStoreConfigured()) return null
  return createSupportEmailAuth({ key, store: getSupportCodeStore, send: async () => false }).sessionEmail(request)
}

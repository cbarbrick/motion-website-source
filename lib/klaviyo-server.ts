import 'server-only'
// Server-side Klaviyo events via the private API key (KLAVIYO_PRIVATE_API_KEY).
//
// Why server-side: browser events (klaviyo.js) get blocked by ad-blockers / iOS, so a
// lead can be lost. Sending the same event server-side from a Next API route is reliable
// and creates/updates the profile with the real email. Use it for high-intent moments
// where we already have the email (form submissions), alongside the client identify/track.
//
// The key is server-only — this module must never be imported into a client component.
// Stays inert (returns { skipped: true }) until the key is configured in the environment.

const KLAVIYO_API = 'https://a.klaviyo.com/api'
const REVISION = '2024-10-15'

export interface ServerEventInput {
  event: string
  email: string
  properties?: Record<string, unknown>
  value?: number
  /** Extra profile attributes, e.g. { first_name, last_name, phone_number }. */
  profile?: Record<string, unknown>
}

export type ServerEventResult =
  | { ok: true }
  | { ok: false; skipped: true }
  | { ok: false; status?: number; error: string }

export interface ServerSubscribeInput {
  email: string
  phone?: string // E.164, e.g. +15005550006
  listId: string
  source?: string
}

// Subscribe a profile to a list with EXPLICIT email + SMS marketing consent, server-side via the
// private key. Unlike the browser client endpoint, this works from any origin (localhost included),
// is not blocked by ad-blockers, and can set SMS consent (the client endpoint can't). Inert until
// the key is set. Uses Klaviyo's bulk subscribe job (accepts one profile at a time here).
export async function klaviyoServerSubscribe(input: ServerSubscribeInput): Promise<ServerEventResult> {
  const key = process.env.KLAVIYO_PRIVATE_API_KEY
  if (!key) return { ok: false, skipped: true }
  const { email, phone, listId, source = 'Urus Giveaway waiver' } = input
  if (!email || !listId) return { ok: false, error: 'email and listId required' }

  const subscriptions: Record<string, unknown> = { email: { marketing: { consent: 'SUBSCRIBED' } } }
  if (phone) subscriptions.sms = { marketing: { consent: 'SUBSCRIBED' } }
  const attrs: Record<string, unknown> = { email, subscriptions }
  if (phone) attrs.phone_number = phone

  try {
    const res = await fetch(`${KLAVIYO_API}/profile-subscription-bulk-create-jobs/`, {
      method: 'POST',
      signal: AbortSignal.timeout(10000),
      headers: {
        Authorization: `Klaviyo-API-Key ${key}`,
        revision: REVISION,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        data: {
          type: 'profile-subscription-bulk-create-job',
          attributes: {
            custom_source: source,
            profiles: { data: [{ type: 'profile', attributes: attrs }] },
          },
          relationships: { list: { data: { type: 'list', id: listId } } },
        },
      }),
    })
    if (!res.ok) {
      const text = await res.text().catch(() => '')
      return { ok: false, status: res.status, error: text || res.statusText }
    }
    return { ok: true }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'request failed' }
  }
}

export async function klaviyoServerEvent(input: ServerEventInput): Promise<ServerEventResult> {
  const key = process.env.KLAVIYO_PRIVATE_API_KEY
  if (!key) return { ok: false, skipped: true }

  const { event, email, properties = {}, value, profile = {} } = input

  try {
    const res = await fetch(`${KLAVIYO_API}/events/`, {
      method: 'POST',
      signal: AbortSignal.timeout(10000),
      headers: {
        Authorization: `Klaviyo-API-Key ${key}`,
        revision: REVISION,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        data: {
          type: 'event',
          attributes: {
            properties,
            metric: { data: { type: 'metric', attributes: { name: event } } },
            profile: { data: { type: 'profile', attributes: { email, ...profile } } },
            ...(value != null ? { value } : {}),
            time: new Date().toISOString(),
          },
        },
      }),
    })

    if (!res.ok) {
      const text = await res.text().catch(() => '')
      return { ok: false, status: res.status, error: text || res.statusText }
    }
    return { ok: true }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'request failed' }
  }
}

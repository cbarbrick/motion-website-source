import 'server-only'
// ── Resource library file storage — Supabase Storage (Phase 8) ──
// Files go browser -> Supabase directly through a short-lived signed upload URL, so large clips
// never pass through (or hit the size limit of) our own server. The bucket is PUBLIC-read:
// these are brand assets partners download. Uses the REST API directly (no SDK).
//
// Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (server-only), SUPABASE_BUCKET (default
// "partner-resources"). With none set, the library still works for link-type resources.

const URL_ = (process.env.SUPABASE_URL || '').replace(/\/$/, '')
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
const BUCKET = process.env.SUPABASE_BUCKET || 'partner-resources'

export const storageReady = () => !!(URL_ && KEY)
export const MAX_UPLOAD_BYTES = 200 * 1024 * 1024

const safeName = (n: string) => n.normalize('NFKD').replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(-80) || 'file'

export interface SignedUpload { uploadUrl: string; publicUrl: string; path: string }

export async function createSignedUpload(filename: string): Promise<SignedUpload> {
  if (!URL_ || !KEY) throw new Error('File storage is not connected yet. Add the resource as a link instead.')
  const path = `${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID().slice(0, 8)}-${safeName(filename)}`
  const res = await fetch(`${URL_}/storage/v1/object/upload/sign/${BUCKET}/${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, apikey: KEY, 'Content-Type': 'application/json' },
    body: '{}',
  })
  const json = (await res.json().catch(() => ({}))) as { url?: string; message?: string; error?: string }
  if (!res.ok || !json.url) throw new Error(`Storage refused the upload: ${json.message || json.error || res.status}`)
  return {
    uploadUrl: `${URL_}/storage/v1${json.url}`,
    publicUrl: `${URL_}/storage/v1/object/public/${BUCKET}/${path}`,
    path,
  }
}

export async function deleteStoredFile(path: string): Promise<void> {
  if (!URL_ || !KEY || !path) return
  await fetch(`${URL_}/storage/v1/object/${BUCKET}/${path}`, { method: 'DELETE', headers: { Authorization: `Bearer ${KEY}`, apikey: KEY } }).catch(() => {})
}

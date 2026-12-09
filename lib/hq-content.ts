// ── Partner-facing content the admins control (Phase 8) ──
// Blueprint steps + approved claims live in affiliate_settings (keys `blueprint`, `claims`);
// announcements and the resource library have their own tables. All of it shows up in the
// partner app immediately — no deploy.

import { sql, ensureAffiliateSchema, getAffiliateSettings, setAffiliateSetting } from './affiliate-db'
import { deleteStoredFile } from './hq-storage'

// ── claims ──
export interface Claims { can: string[]; never: string[] }
export const DEFAULT_CLAIMS: Claims = {
  can: ['Nicotine-free', 'Eight active ingredients for focus and clean energy', '40mg natural caffeine per pouch', 'Three flavors: Blue Raspberry, Mint, Mango'],
  never: [
    'Add #ad to every post. It is the law, not a suggestion.',
    'Never say "no crash" or "no jitters", and make no health or medical claims.',
    'No income claims when you recruit. Joining is free and you earn only from real sales.',
    'Do not post your code on coupon sites or run search ads on the MOTION name.',
    'Your own purchases never earn commission.',
  ],
}
const lines = (v: unknown) => (Array.isArray(v) ? v : String(v ?? '').split('\n')).map((x) => String(x).trim()).filter(Boolean).slice(0, 40)

export async function getClaims(): Promise<Claims> {
  try {
    const c = (await getAffiliateSettings()).claims as Partial<Claims> | undefined
    if (c && Array.isArray(c.can) && Array.isArray(c.never)) return { can: c.can, never: c.never }
  } catch { /* defaults */ }
  return DEFAULT_CLAIMS
}
export async function saveClaims(can: unknown, never: unknown): Promise<void> {
  await setAffiliateSetting('claims', { can: lines(can), never: lines(never) })
}

// ── announcements ──
export interface Announcement { id: number; title: string; body: string; active: boolean; createdBy: string | null; createdAt: string }
const toAnn = (r: Record<string, unknown>): Announcement => ({
  id: Number(r.id), title: r.title as string, body: r.body as string, active: !!r.active,
  createdBy: (r.created_by as string | null) ?? null, createdAt: new Date(r.created_at as string).toISOString(),
})
export async function listAnnouncements(activeOnly = false): Promise<Announcement[]> {
  if (!sql) return []
  await ensureAffiliateSchema()
  const rows = (activeOnly
    ? await sql`SELECT * FROM affiliate_announcements WHERE active ORDER BY created_at DESC LIMIT 3`
    : await sql`SELECT * FROM affiliate_announcements ORDER BY created_at DESC LIMIT 100`) as Record<string, unknown>[]
  return rows.map(toAnn)
}
export async function createAnnouncement(title: string, body: string, by: string): Promise<void> {
  if (!sql) throw new Error('DB not configured')
  if (!title.trim()) throw new Error('Give the announcement a title.')
  await sql`INSERT INTO affiliate_announcements (title, body, created_by) VALUES (${title.trim().slice(0, 120)}, ${body.trim().slice(0, 1000)}, ${by})`
}
export async function setAnnouncementActive(id: number, active: boolean): Promise<void> {
  if (!sql) throw new Error('DB not configured')
  await sql`UPDATE affiliate_announcements SET active = ${active} WHERE id = ${id}`
}
export async function deleteAnnouncement(id: number): Promise<void> {
  if (!sql) throw new Error('DB not configured')
  await sql`DELETE FROM affiliate_announcements WHERE id = ${id}`
}

// ── resource library ──
export interface Resource { id: number; kind: 'file' | 'link'; title: string; description: string; folder: string; url: string; mime: string | null; size: number | null }
export async function listResources(): Promise<Resource[]> {
  if (!sql) return []
  await ensureAffiliateSchema()
  const rows = (await sql`SELECT * FROM affiliate_resources ORDER BY folder, created_at DESC`) as Record<string, unknown>[]
  return rows.map((r) => ({
    id: Number(r.id), kind: r.kind === 'file' ? 'file' : 'link', title: r.title as string, description: r.description as string,
    folder: r.folder as string, url: r.url as string, mime: (r.mime as string | null) ?? null, size: r.size == null ? null : Number(r.size),
  }))
}
export async function createResource(r: { kind: 'file' | 'link'; title: string; description?: string; folder?: string; url: string; storagePath?: string | null; mime?: string | null; size?: number | null }): Promise<void> {
  if (!sql) throw new Error('DB not configured')
  await ensureAffiliateSchema()
  if (!r.title.trim()) throw new Error('Give the resource a title.')
  if (!/^https:\/\/\S+$/i.test(r.url.trim())) throw new Error('The link must start with https://')
  await sql`
    INSERT INTO affiliate_resources (kind, title, description, folder, url, storage_path, mime, size)
    VALUES (${r.kind}, ${r.title.trim().slice(0, 120)}, ${(r.description ?? '').trim().slice(0, 400)}, ${(r.folder ?? '').trim().slice(0, 60) || 'General'},
            ${r.url.trim()}, ${r.storagePath ?? null}, ${r.mime ?? null}, ${r.size ?? null})
  `
}
export async function deleteResource(id: number): Promise<void> {
  if (!sql) throw new Error('DB not configured')
  const rows = (await sql`DELETE FROM affiliate_resources WHERE id = ${id} RETURNING storage_path`) as { storage_path: string | null }[]
  if (rows[0]?.storage_path) await deleteStoredFile(rows[0].storage_path)
}

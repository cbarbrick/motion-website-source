import { NextResponse } from 'next/server'
import { getSessionAdmin } from '@/lib/hq-session'
import { createSignedUpload, MAX_UPLOAD_BYTES } from '@/lib/hq-storage'

// POST /api/hq/upload-url { filename, size } — full admins only. Returns a short-lived URL the
// browser uploads the file to directly (Supabase Storage), plus the public URL it will live at.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const admin = await getSessionAdmin()
  if (!admin || admin.role !== 'admin') return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 })
  const body = (await req.json().catch(() => null)) as { filename?: unknown; size?: unknown } | null
  const filename = typeof body?.filename === 'string' ? body.filename : ''
  const size = Number(body?.size)
  if (!filename) return NextResponse.json({ ok: false, error: 'filename required' }, { status: 400 })
  if (!(size > 0) || size > MAX_UPLOAD_BYTES) return NextResponse.json({ ok: false, error: 'Files can be up to 200 MB.' }, { status: 400 })
  try {
    return NextResponse.json({ ok: true, ...(await createSignedUpload(filename)) })
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 503 })
  }
}

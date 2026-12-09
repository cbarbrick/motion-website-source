import { getSessionAdmin } from '@/lib/hq-session'
import { getAllEntrants, dbReady } from '@/lib/giveaway-db'

// Entrant export requires the existing staff administrator session.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'


const cell = (v: unknown) => {
  const raw = String(v ?? '')
  // Prevent spreadsheet formulas in exported customer-supplied fields.
  const s = /^[=+@\-\t\r]/.test(raw) ? `'${raw}` : raw
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export async function GET() {
  const admin = await getSessionAdmin()
  if (!admin || admin.role !== 'admin') {
    return new Response('Unauthorized', { status: 401, headers: { 'Cache-Control': 'no-store' } })
  }
  if (!dbReady()) {
    return new Response('DB not configured', { status: 503 })
  }
  const rows = await getAllEntrants()
  const headers = ['email', 'first_name', 'last_name', 'phone', 'total_entries', 'total_spend', 'order_count', 'first_seen', 'last_order_at']
  const lines = [headers.join(',')]
  for (const r of rows) lines.push(headers.map((h) => cell(r[h])).join(','))
  const csv = lines.join('\r\n')
  return new Response(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': `attachment; filename="urus-entrants-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  })
}

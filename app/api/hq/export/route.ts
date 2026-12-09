import { NextResponse } from 'next/server'
import { getSessionAdmin } from '@/lib/hq-session'
import { audit } from '@/lib/hq-admins'
import { listPayouts, listCommissions, listPartners, getReport, reportRange, toCsv } from '@/lib/hq-data'

// GET /api/hq/export?type=payouts|commissions|partners|report[&status=][&range=] — CSV download,
// full admins only (these files hold partner emails and payout addresses). Every export is logged.
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const iso = (v: unknown) => (v ? new Date(v as string).toISOString().slice(0, 10) : '')

export async function GET(req: Request) {
  const admin = await getSessionAdmin()
  if (!admin || admin.role !== 'admin') return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 })
  const q = new URL(req.url).searchParams
  const type = q.get('type') || ''
  let csv = ''
  if (type === 'payouts') {
    const rows = await listPayouts(q.get('status') || undefined)
    csv = toCsv(['Period', 'Partner', 'Code', 'Email', 'Method', 'Send to', 'Amount', 'Status', 'Paid on', 'Note'],
      rows.map((r) => [r.period as string, `${r.first_name ?? ''} ${r.last_name ?? ''}`.trim(), r.code as string, r.email as string, (r.payout_method as string) ?? '', (r.payout_email as string) ?? '', Number(r.amount), r.status as string, iso(r.paid_at), (r.note as string) ?? '']))
  } else if (type === 'commissions') {
    const rows = await listCommissions(null, { status: q.get('status') || '', limit: 5000 })
    csv = toCsv(['Date', 'Order', 'Partner code', 'Type', 'Renewal', 'Sale', 'Rate %', 'Commission', 'Status', 'Note'],
      rows.map((r) => [iso(r.created_at), r.shopify_order_id as string, r.code as string, r.kind as string, r.is_renewal ? 'yes' : 'no', Number(r.basis_amount), Number(r.rate), Number(r.amount), r.status as string, (r.adjust_note as string) ?? '']))
  } else if (type === 'partners') {
    const rows = await listPartners(null, { limit: null })
    csv = toCsv(['Code', 'Name', 'Email', 'Tier', 'Custom rate', 'Status', 'Recruiter', 'W-9', 'Sales this month', 'Owed', 'Recruits', 'Approved'],
      rows.map((r) => [r.code as string, `${r.first_name ?? ''} ${r.last_name ?? ''}`.trim(), r.email as string, r.tier as string, r.custom_rate == null ? '' : Number(r.custom_rate), r.status as string, (r.recruiter_code as string) ?? '', r.w9_on_file ? 'yes' : 'no', Number(r.month_sales), Number(r.owed), Number(r.recruits), iso(r.approved_at)]))
  } else if (type === 'report') {
    const range = reportRange(q.get('range') || 'month')
    const rows = await getReport(null, range.start, range.end)
    csv = toCsv(['Partner', 'Code', 'Tier', 'Sales', 'New sales', 'Renewal sales', 'Orders', 'Commission', 'Team overrides', 'Clicks', 'Conversion %'],
      rows.map((r) => [r.name, r.code, r.tier, r.sales, r.newSales, r.renewalSales, r.orders, r.commission, r.overrides, r.clicks, r.conversion]))
  } else {
    return NextResponse.json({ ok: false, error: 'unknown export type' }, { status: 400 })
  }
  await audit(admin.email, 'export', type)
  return new Response(csv, {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="motion-partners-${type}-${new Date().toISOString().slice(0, 10)}.csv"`, 'Cache-Control': 'no-store' },
  })
}

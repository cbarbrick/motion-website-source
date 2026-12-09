import type { Metadata } from 'next'
import Link from 'next/link'
import { requireAdmin } from '@/lib/hq-session'
import { scopeIds } from '@/lib/hq-admins'
import { listPartners, loadHqSettings } from '@/lib/hq-data'
import { money } from '@/lib/partner-format'

export const metadata: Metadata = { title: 'Partners' }
export const dynamic = 'force-dynamic'

const BADGE: Record<string, string> = { approved: 'on', paused: 'warn', removed: 'bad', rejected: 'bad', denied: 'bad' }

export default async function PartnersPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; page?: string }> }) {
  const admin = await requireAdmin()
  const { q = '', status = '', page: rawPage = '1' } = await searchParams
  const page = /^\d+$/.test(rawPage) ? Math.max(1, Math.min(100000, Number(rawPage))) : 1
  const pageSize = 50
  const [rows, settings] = await Promise.all([listPartners(await scopeIds(admin), { q, status, limit: pageSize, offset: (page - 1) * pageSize }), loadHqSettings()])
  const total = Number(rows[0]?.total_count || 0)
  const pageLink = (p: number) => `/partners-hq/partners?${new URLSearchParams({ q, status, page: String(p) })}`
  const tierLabel = (k: unknown) => settings.tiers.find((t) => t.key === k)?.label ?? String(k)
  return (
    <div className="pp-page">
      <div className="pp-head">
        <div className="pp-kicker cyan">/ Partners</div>
        <h1>{total} {total === 1 ? 'partner' : 'partners'}</h1>
      </div>
      <div className="hq-row between">
        <form className="hq-inline" method="GET">
          <input type="search" name="q" defaultValue={q} placeholder="Name, email or code" aria-label="Search partners" />
          <select name="status" defaultValue={status} aria-label="Status">
            <option value="">Any status</option><option value="approved">Active</option><option value="paused">Paused</option><option value="removed">Removed</option><option value="rejected">Rejected</option><option value="denied">Denied (BixGrow)</option>
          </select>
          <button type="submit" className="btn btn-ghost">Filter</button>
        </form>
        {admin.role === 'admin' && <a className="btn btn-ghost" href="/api/hq/export?type=partners">Export CSV</a>}
      </div>
      <div className="hq-row between" aria-label="Partner pages"><span>Page {page}. Up to {pageSize} partners per page.</span>{page > 1 && <Link href={pageLink(page - 1)}>Previous page</Link>}{page * pageSize < total && <Link href={pageLink(page + 1)}>Next page</Link>}</div>
      <div className="pp-card">
        {rows.length === 0 ? <p className="pp-empty">No partners match.</p> : (
          <div className="pp-tablewrap"><table className="pp-table">
            <thead><tr><th>Partner</th><th>Code</th><th>Tier</th><th>Status</th><th>Recruited by</th><th>Team</th><th>Sales this month</th><th className="num">Owed</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.id as string}>
                <td><Link href={`/partners-hq/partners/${r.id}`}><b>{`${r.first_name ?? ''} ${r.last_name ?? ''}`.trim() || (r.code as string)}</b></Link><br /><span className="pp-muted">{r.email as string}</span></td>
                <td>{r.code as string}</td>
                <td>{r.program_version === 'bixgrow_v1' ? String(r.source_program) : tierLabel(r.tier)}{r.custom_rate != null && <> <span className="hq-badge">{Number(r.custom_rate)}% custom</span></>}</td>
                <td><span className={`hq-badge ${BADGE[r.status as string] ?? ''}`}>{r.status === 'approved' ? 'Active' : (r.status as string)}</span></td>
                <td>{(r.recruiter_code as string) || '-'}</td>
                <td>{Number(r.recruits)}</td>
                <td>{money(Number(r.month_sales))}</td>
                <td className="num">{money(Number(r.owed))}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </div>
    </div>
  )
}

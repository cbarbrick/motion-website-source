import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireAdmin } from '@/lib/hq-session'
import { scopeIds, inScope } from '@/lib/hq-admins'
import { getPartner, loadHqSettings, listCommissions } from '@/lib/hq-data'
import { getPortalSummary, getPortalTeam, getPortalPayouts } from '@/lib/affiliate-portal'
import { money, shortDate, statusLabel, kindLabel, monthLabel } from '@/lib/partner-format'
import { savePartner } from '../../../actions'

export const metadata: Metadata = { title: 'Partner' }
export const dynamic = 'force-dynamic'

export default async function PartnerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin()
  const { id } = await params
  const scope = await scopeIds(admin)
  const p = await getPartner(id)
  if (!p || !inScope(scope, id)) notFound()
  const settings = await loadHqSettings()
  const [sum, team, payouts, rows] = await Promise.all([getPortalSummary(p, settings), getPortalTeam(id), getPortalPayouts(id), listCommissions(scope, { affiliateId: id, limit: 25 })])
  const s = (v: unknown) => (typeof v === 'string' ? v : '')
  const isAdmin = admin.role === 'admin'
  const contractProgram = p.program_version === 'athlete_15_v1'
  const importedProgram = p.program_version === 'bixgrow_v1'

  return (
    <div className="pp-page">
      <div className="pp-head">
        <div className="pp-kicker cyan">/ <Link href="/partners-hq/partners">Partners</Link></div>
        <h1>{`${s(p.first_name)} ${s(p.last_name)}`.trim() || s(p.code)}</h1>
        <p>{s(p.email)} / code {s(p.code)} / {p.status === 'approved' ? 'active' : s(p.status)}{p.approved_at ? ` since ${shortDate(p.approved_at as string)}` : ''}</p>
      </div>
      {isAdmin && contractProgram && <div className="pp-card"><h2>Signed contract program</h2><p>Flat 15% of eligible Net Sales, no minimum payout. Manage activation, extensions and notices from the agreement.</p><Link className="btn btn-primary" href={`/partners-hq/contracts/${id}`}>Manage agreement & commission-only term</Link></div>}
      <div className="pp-stats four">
        <div className="pp-stat"><span>Sales this month</span><b>{money(sum.monthSales)}</b><i>{sum.monthOrders} orders, {sum.monthClicks} clicks</i></div>
        <div className="pp-stat"><span>Earned this month</span><b className="pp-cyan">{money(sum.monthEarned)}</b><i>{contractProgram ? 'Contract' : `${sum.tier.label} tier`}, {sum.rate}%</i></div>
        <div className="pp-stat"><span>Owed</span><b>{money(sum.pending + sum.cleared + sum.queued)}</b><i>{money(sum.cleared)} cleared</i></div>
        <div className="pp-stat"><span>Paid to date</span><b>{money(sum.paidTotal)}</b><i>{payouts.length} payouts</i></div>
      </div>

      <div className="hq-two">
        <div className="pp-card">
          <h2>Profile</h2>
          <div className="partner-rows">
            <div className="partner-row"><span>Recruited by</span><b>{p.recruiter_code ? `${s(p.recruiter_name)} (${s(p.recruiter_code)})` : 'Nobody'}</b></div>
            <div className="partner-row"><span>Instagram</span><b>{s(p.instagram) ? `@${s(p.instagram)}` : '-'}</b></div>
            <div className="partner-row"><span>TikTok</span><b>{s(p.tiktok) ? `@${s(p.tiktok)}` : '-'}</b></div>
            <div className="partner-row"><span>Audience</span><b>{s(p.audience) || '-'}</b></div>
            <div className="partner-row"><span>Phone</span><b>{s(p.phone) || '-'}</b></div>
            <div className="partner-row"><span>Payout</span><b>{s(p.payout_method) ? `${s(p.payout_method)} / ${s(p.payout_email) || 'no address'}` : 'Not set'}</b></div>
            <div className="partner-row"><span>W-9</span><b>{p.w9_on_file ? 'On file' : 'Missing'}</b></div>
            <div className="partner-row"><span>Shopify code</span><b>{p.shopify_price_rule_id ? 'Live' : 'Not created'}</b></div>
          </div>
        </div>

        {isAdmin ? (
          <form action={savePartner} className="pp-card">
            <h2>Manage</h2>
            <input type="hidden" name="id" value={id} />{contractProgram && <><input type="hidden" name="status" value={s(p.status)} /><input type="hidden" name="tier" value={s(p.tier)} /></>}
            <div className="fgrid">
              <div className="field"><label htmlFor="pm-tier">Tier</label>
                <select id="pm-tier" name="tier" disabled={contractProgram || importedProgram} defaultValue={s(p.tier)}>{importedProgram && <option value="bixgrow">{String(p.source_program)}</option>}{settings.tiers.map((t) => <option key={t.key} value={t.key}>{t.label} ({t.rate}%)</option>)}</select>
              </div>
              <div className="field"><label htmlFor="pm-rate">Custom rate %</label>
                {contractProgram ? <input id="pm-rate" name="customRate" readOnly value="15" /> : <select id="pm-rate" name="customRate" defaultValue={Number(p.custom_rate) === 10 ? '10' : '15'}><option value="10">10%</option><option value="15">15%</option></select>}
              </div>
              <div className="field"><label htmlFor="pm-status">Status</label>
                <select id="pm-status" name="status" defaultValue={s(p.status)} disabled={contractProgram || p.status === 'pending' || p.status === 'rejected'}>
                  <option value="denied">Denied</option><option value="approved">Active</option><option value="paused">Paused (cannot earn)</option><option value="removed">Removed</option>
                  {(p.status === 'pending' || p.status === 'rejected') && <option value={s(p.status)}>{s(p.status)}</option>}
                </select>
              </div>
              <div className="field"><label htmlFor="pm-rec">Recruiter code</label>
                <input id="pm-rec" name="recruiterCode" readOnly={importedProgram} type="text" defaultValue={s(p.recruiter_code)} placeholder="Blank = nobody" />
              </div>
              <div className="field full"><label htmlFor="pm-notes">Private notes</label>
                <textarea id="pm-notes" name="notes" defaultValue={s(p.notes)} placeholder="Only the team sees this"></textarea>
              </div>
            </div>
            <label className="hq-check"><input type="checkbox" name="w9" defaultChecked={!!p.w9_on_file} /> W-9 received</label>
            <div><button type="submit" className="btn btn-primary pp-save">Save partner</button></div>
            <p className="pp-fine">{contractProgram ? 'The signed agreement controls compensation. Use Manage agreement for extensions and termination notices.' : importedProgram ? 'Current commissions are 10% or 15%. Changes apply to future sales; already-earned commissions keep their recorded amounts. No recruiting commissions apply.' : 'Tier changes here hold until the next monthly recalculation. A custom rate overrides the tier until you clear it.'}</p>
          </form>
        ) : (
          <div className="pp-card"><h2>Manage</h2><p className="pp-empty">Rates, status and payouts are handled by MOTION admins.</p></div>
        )}
      </div>

      <div className="pp-card">
        <h2>Team ({team.members.length})</h2>
        {team.members.length === 0 ? <p className="pp-empty">No recruits.</p> : (
          <div className="pp-tablewrap"><table className="pp-table">
            <thead><tr><th>Creator</th><th>Status</th><th>Their sales this month</th><th className="num">Override earned</th></tr></thead>
            <tbody>{team.members.map((m) => <tr key={m.code}><td><b>{m.firstName}</b> <span className="pp-muted">{m.code}</span></td><td>{m.status === 'approved' ? 'Active' : 'In review'}</td><td>{money(m.monthSales)}</td><td className="num">{money(m.yourOverride)}</td></tr>)}</tbody>
          </table></div>
        )}
      </div>

      <div className="pp-card">
        <div className="hq-row between"><h2>Recent commissions</h2><Link href={`/partners-hq/ledger?partner=${id}`} className="pp-more" style={{ marginTop: 0 }}>Open in the ledger</Link></div>
        {rows.length === 0 ? <p className="pp-empty">No sales yet.</p> : (
          <div className="pp-tablewrap"><table className="pp-table">
            <thead><tr><th>Date</th><th>Order</th><th>Type</th><th>Sale</th><th>Status</th><th className="num">Commission</th></tr></thead>
            <tbody>{rows.map((r) => <tr key={r.id as number}><td>{shortDate(r.created_at as string)}</td><td>{r.shopify_order_id as string}</td><td>{kindLabel(r.kind as string, !!r.is_renewal)}</td><td>{money(Number(r.basis_amount))}</td><td>{statusLabel(r.status as string)}</td><td className="num">{money(Number(r.amount))}</td></tr>)}</tbody>
          </table></div>
        )}
      </div>

      {payouts.length > 0 && (
        <div className="pp-card">
          <h2>Payouts</h2>
          <div className="pp-tablewrap"><table className="pp-table">
            <thead><tr><th>Period</th><th>Status</th><th>Paid on</th><th className="num">Amount</th></tr></thead>
            <tbody>{payouts.map((x) => <tr key={x.id}><td>{monthLabel(x.period)}</td><td>{x.status === 'paid' ? 'Paid' : 'To pay'}</td><td>{x.paidAt ? shortDate(x.paidAt) : '-'}</td><td className="num">{money(x.amount)}</td></tr>)}</tbody>
          </table></div>
        </div>
      )}
    </div>
  )
}

import type { Metadata } from 'next'
import { requireAdmin } from '@/lib/hq-session'
import { scopeIds } from '@/lib/hq-admins'
import { listApplicationsScoped } from '@/lib/hq-data'
import { shopifyAdminReady } from '@/lib/shopify-admin'
import { shortDate } from '@/lib/partner-format'
import { approveApplication, rejectApplication } from '../../actions'

export const metadata: Metadata = { title: 'Applications' }
export const dynamic = 'force-dynamic'

export default async function ApplicationsPage() {
  const admin = await requireAdmin()
  const apps = await listApplicationsScoped(await scopeIds(admin))
  const shopify = shopifyAdminReady()
  const s = (v: unknown) => (typeof v === 'string' ? v : '')
  return (
    <div className="pp-page">
      <div className="pp-head">
        <div className="pp-kicker cyan">/ Applications</div>
        <h1>{apps.length} waiting</h1>
        <p>New standard signups are automatic and do not enter this queue. These are older applications. You can approve an unsigned application for the standard program; the applicant then signs the new terms in their account.</p>
      </div>
      {!shopify && apps.some(a => a.program_version !== 'athlete_15_v1') && <div className="hq-flash err" style={{ margin: 0 }}>Shopify Admin is not connected on this server, so codes cannot be created. Approve with &ldquo;no Shopify code&rdquo; ticked, or connect it first.</div>}
      {apps.length === 0 && <div className="pp-card"><p className="pp-empty">Nothing to review.</p></div>}
      {apps.map((a) => (
        <div key={s(a.id)} className="pp-card hq-app">
          <div>
            <h2>{s(a.first_name)} {s(a.last_name)}</h2>
            <div className="hq-meta">
              <span><b>{s(a.email)}</b></span>
              {s(a.phone) && <span>{s(a.phone)}</span>}
              <span>Applied {shortDate(a.created_at as string)}</span>
              <span>{a.recruiter_code ? <>Recruited by <b>{s(a.recruiter_name) || s(a.recruiter_code)}</b></> : 'Applied directly'}</span>
            </div>
            <div className="hq-meta">
              {s(a.instagram) && <span>Instagram <a href={`https://instagram.com/${encodeURIComponent(s(a.instagram))}`} target="_blank" rel="noopener noreferrer"><b>@{s(a.instagram)}</b></a></span>}
              {s(a.tiktok) && <span>TikTok <a href={`https://www.tiktok.com/@${encodeURIComponent(s(a.tiktok))}`} target="_blank" rel="noopener noreferrer"><b>@{s(a.tiktok)}</b></a></span>}
              {s(a.audience) && <span>Audience <b>{s(a.audience)}</b></span>}
            </div>
            {s(a.about) && <p className="hq-about">{s(a.about)}</p>}
          </div>
          <div className="hq-app-actions">
            {a.program_version === 'athlete_15_v1' ? <a className="btn btn-primary" href={`/partners-hq/contracts/${s(a.id)}`}>Review agreement & approve</a> : <form action={approveApplication} className="hq-stack" style={{ gap: 8 }}>
              <input type="hidden" name="id" value={s(a.id)} />
              <label className="pp-muted" htmlFor={`code-${s(a.id)}`}>Discount code</label>
              <input id={`code-${s(a.id)}`} className="hq-input" name="code" type="text" defaultValue={s(a.code)} readOnly={admin.role !== 'admin'} maxLength={20} />
              <label className="hq-check"><input type="checkbox" name="skipCode" defaultChecked={!shopify} /> Approve with no Shopify code</label>
              <button type="submit" className="btn btn-primary">Approve</button>
            </form>}
            <form action={rejectApplication}>
              <input type="hidden" name="id" value={s(a.id)} />
              <button type="submit" className="btn btn-ghost hq-danger pp-wide">Reject</button>
            </form>
          </div>
        </div>
      ))}
    </div>
  )
}

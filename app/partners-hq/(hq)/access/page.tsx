import type { Metadata } from 'next'
import { requireAdmin } from '@/lib/hq-session'
import { listAdmins } from '@/lib/hq-admins'
import { sql } from '@/lib/affiliate-db'
import { saveAccess, removeAccess } from '../../actions'

export const metadata: Metadata = { title: 'Access' }
export const dynamic = 'force-dynamic'

export default async function AccessPage() {
  await requireAdmin('admin')
  const admins = await listAdmins()
  const scoped = admins.map((a) => a.scopeAffiliateId).filter(Boolean) as string[]
  const codes = new Map<string, string>()
  if (sql && scoped.length) {
    const rows = (await sql`SELECT id, code FROM affiliates WHERE id = ANY(${scoped}::text[])`) as { id: string; code: string }[]
    rows.forEach((r) => codes.set(r.id, r.code))
  }
  return (
    <div className="pp-page">
      <div className="pp-head">
        <div className="pp-kicker cyan">/ Access</div>
        <h1>Who can get in here</h1>
        <p>Everyone signs in with a one-time code sent to their email. There are no passwords to share or reset.</p>
      </div>
      <div className="hq-two">
        <div className="pp-card">
          <h2>People</h2>
          {admins.map((a) => (
            <div key={a.email} className="pp-line">
              <div>
                <b>{a.name ? `${a.name} / ` : ''}{a.email}</b>
                <span>{a.role === 'admin' ? 'Full admin' : `Manager of ${codes.get(a.scopeAffiliateId ?? '') ?? 'a network'}`}{a.root ? ' / permanent' : ''}</span>
              </div>
              {!a.root && <form action={removeAccess}><input type="hidden" name="email" value={a.email} /><button type="submit" className="btn btn-ghost hq-danger">Remove</button></form>}
            </div>
          ))}
        </div>
        <form action={saveAccess} className="pp-card">
          <h2>Add or change someone</h2>
          <div className="fgrid">
            <div className="field"><label htmlFor="ac-email">Email</label><input id="ac-email" name="email" type="email" required placeholder="name@email.com" /></div>
            <div className="field"><label htmlFor="ac-name">Name</label><input id="ac-name" name="name" type="text" maxLength={60} /></div>
            <div className="field"><label htmlFor="ac-role">Role</label>
              <select id="ac-role" name="role" defaultValue="manager"><option value="manager">Manager (limited)</option><option value="admin">Full admin</option></select>
            </div>
            <div className="field"><label htmlFor="ac-net">Manager&rsquo;s network (partner code)</label><input id="ac-net" name="networkCode" type="text" placeholder="JULES" /></div>
          </div>
          <button type="submit" className="btn btn-primary pp-save">Save access</button>
          <p className="pp-fine"><b>Manager:</b> sees and approves applications, partners, sales and reports for one partner&rsquo;s network (that partner and everyone recruited beneath them). No rates, settings, payouts, corrections, content or access. <b>Full admin:</b> everything.</p>
        </form>
      </div>
    </div>
  )
}

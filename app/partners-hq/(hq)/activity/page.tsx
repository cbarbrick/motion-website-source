import type { Metadata } from 'next'
import { requireAdmin } from '@/lib/hq-session'
import { listAudit } from '@/lib/hq-admins'

export const metadata: Metadata = { title: 'Activity log' }
export const dynamic = 'force-dynamic'

const LABELS: Record<string, string> = {
  'application.approve': 'Approved an application', 'application.reject': 'Rejected an application', 'partner.update': 'Edited a partner',
  'settings.update': 'Changed program settings', 'payout.batch': 'Built a payout batch', 'payout.paid': 'Marked a payout paid',
  'commission.set': 'Adjusted a commission', 'commission.reverse': 'Reversed a commission', 'flag.cleared': 'Cleared a fraud flag',
  'flag.confirmed': 'Confirmed a fraud flag', 'flag.scan': 'Ran the fraud scan', 'content.blueprint': 'Edited the blueprint',
  'content.claims': 'Edited claims and rules', 'content.announce': 'Posted an announcement', 'content.resource.add': 'Added a resource',
  'content.resource.remove': 'Removed a resource', 'access.save': 'Gave or changed access', 'access.remove': 'Removed access', export: 'Exported a CSV',
}
const when = (v: unknown) => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York', timeZoneName: 'short' }).format(new Date(v as string))

export default async function ActivityPage() {
  await requireAdmin('admin')
  const rows = await listAudit(300)
  return (
    <div className="pp-page">
      <div className="pp-head">
        <div className="pp-kicker cyan">/ Activity log</div>
        <h1>Who did what</h1>
        <p>Every change made in Partner HQ, newest first. Entries cannot be edited or deleted here.</p>
      </div>
      <div className="pp-card">
        {rows.length === 0 ? <p className="pp-empty">Nothing yet.</p> : (
          <div className="pp-tablewrap"><table className="pp-table">
            <thead><tr><th>When</th><th>Who</th><th>What</th><th>On</th><th>Details</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.id as number}>
                <td>{when(r.created_at)}</td><td>{r.actor as string}</td>
                <td><b>{LABELS[r.action as string] ?? (r.action as string)}</b></td>
                <td>{(r.target as string) || '-'}</td>
                <td className="wrap">{r.detail ? JSON.stringify(r.detail).slice(0, 220) : '-'}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </div>
    </div>
  )
}

import { redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { requirePartner } from '@/lib/affiliate-session'
import { getPortalTeam, loadPortalSettings } from '@/lib/affiliate-portal'
import { SITE_URL } from '@/lib/affiliate-email'
import { money, shortDate } from '@/lib/partner-format'
import CopyField from '@/components/partner/CopyField'

export const metadata: Metadata = { title: 'My team' }
export const dynamic = 'force-dynamic'

export default async function TeamPage() {
  const me = await requirePartner()
  if (['athlete_15_v1', 'bixgrow_v1'].includes(String(me.program_version))) redirect('/partners')
  if (me.status !== 'approved') return null
  const [settings, team] = await Promise.all([loadPortalSettings(), getPortalTeam(me.id as string)])
  const recruit = `${SITE_URL}/partners/apply?ref=${me.code as string}`
  const active = team.members.filter((m) => m.status === 'approved').length

  return (
    <div className="pp-page">
      <div className="pp-head">
        <div className="pp-kicker cyan">/ My team</div>
        <h1>Creators you brought in</h1>
        <p>You earn {settings.overrides.l1}% of your recruits&rsquo; sales and {settings.overrides.l2}% one level down, in any month you make a sale of your own.</p>
      </div>
      <div className="pp-stats four">
        <div className="pp-stat"><span>Your recruits</span><b>{active}</b><i>Approved</i></div>
        <div className="pp-stat"><span>Their recruits</span><b>{team.secondLevel}</b><i>Level 2</i></div>
        <div className="pp-stat"><span>Team earnings</span><b className="pp-cyan">{money(team.overrideMonth)}</b><i>This month</i></div>
      </div>
      <div className="pp-card">
        <h2>Your recruit link</h2>
        <CopyField label="Recruit link" value={recruit} display={recruit.replace(/^https?:\/\/(www\.)?/, '')} />
        <p className="pp-fine">Joining is always free. You earn only from real customer sales, never for signing someone up.</p>
      </div>
      <div className="pp-card">
        <h2>Team</h2>
        {team.members.length === 0
          ? <p className="pp-empty">Nobody yet. Send your recruit link to a creator you would vouch for.</p>
          : (
            <div className="pp-tablewrap">
              <table className="pp-table">
                <thead><tr><th>Creator</th><th>Joined</th><th>Status</th><th>Their sales this month</th><th className="num">You earned</th></tr></thead>
                <tbody>
                  {team.members.map((m) => (
                    <tr key={m.code}>
                      <td><b>{m.firstName}</b> <span className="pp-muted">{m.code}</span></td>
                      <td>{shortDate(m.joined)}</td>
                      <td>{m.status === 'approved' ? 'Active' : 'In review'}</td>
                      <td>{money(m.monthSales)}</td>
                      <td className="num">{money(m.yourOverride)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </div>
    </div>
  )
}

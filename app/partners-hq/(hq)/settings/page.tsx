import type { Metadata } from 'next'
import { requireAdmin } from '@/lib/hq-session'
import { loadHqSettings } from '@/lib/hq-data'
import { saveSettings } from '../../actions'

export const metadata: Metadata = { title: 'Settings' }
export const dynamic = 'force-dynamic'

function N({ id, label, value, hint }: { id: string; label: string; value: number; hint?: string }) {
  return <div className="field"><label htmlFor={`st-${id}`}>{label}</label><input id={`st-${id}`} name={id} type="text" inputMode="decimal" defaultValue={String(value)} required />{hint && <span className="pp-muted">{hint}</span>}</div>
}

export default async function HqSettingsPage() {
  await requireAdmin('admin')
  const s = await loadHqSettings()
  return (
    <div className="pp-page narrow hq-settings">
      <div className="pp-head">
        <div className="pp-kicker cyan">/ Settings</div>
        <h1>Program rules</h1>
        <p>Changes apply to sales from now on. Commissions already recorded keep the rate they were earned at.</p>
      </div>
      <form action={saveSettings} className="hq-stack">
        <div className="pp-card">
          <h2>Tiers</h2>
          <div className="hq-tiergrid">
            {s.tiers.map((t, i) => (
              <div key={t.key} style={{ display: 'contents' }}>
                <div className="field"><label htmlFor={`t-${t.key}-l`}>Tier {i + 1} name</label><input id={`t-${t.key}-l`} name={`tier_${t.key}_label`} type="text" defaultValue={t.label} maxLength={30} required /></div>
                <div className="field"><label htmlFor={`t-${t.key}-m`}>From $ a month</label><input id={`t-${t.key}-m`} name={`tier_${t.key}_min`} type="text" inputMode="decimal" defaultValue={String(t.min)} readOnly={i === 0} required /></div>
                <div className="field"><label htmlFor={`t-${t.key}-r`}>Commission %</label><select id={`t-${t.key}-r`} name={`tier_${t.key}_rate`} defaultValue={t.rate === 10 ? '10' : '15'}><option value="10">10%</option><option value="15">15%</option></select></div>
              </div>
            ))}
          </div>
          <p className="pp-fine">A partner&rsquo;s tier comes from their referred sales last month. They rise straight away and drop at most one tier a month.</p>
        </div>
        <div className="pp-card">
          <h2>Commission limits</h2>
          <input type="hidden" name="l1" value="0" /><input type="hidden" name="l2" value="0" />
          <p>Only 10% and 15% commissions are available. Recruiting bonuses are disabled. New signed agreements use 15%.</p>
        </div>
        <div className="pp-card">
          <h2>Windows</h2>
          <div className="fgrid">
            <N id="cookieDays" label="Link credit window, days" value={s.windows.cookie_days} />
            <N id="pendingDays" label="Return window, days" value={s.windows.pending_days} hint="How long a commission stays pending" />
            <N id="renewalMonths" label="Renewals pay for, months" value={s.windows.renewal_months} hint="0 = forever" />
            <N id="customerPct" label="Customer discount %" value={s.customer_discount.pct} hint="Used when a new partner's code is created" />
          </div>
        </div>
        <div className="pp-card">
          <h2>Payouts</h2>
          <div className="fgrid">
            <N id="payoutDay" label="Payout day of the month" value={s.payout.day} hint="1 to 28" />
            <N id="payoutMin" label="Minimum payout $" value={s.payout.min} hint="Smaller balances roll over" />
          </div>
        </div>
        <div className="pp-card">
          <h2>Partner shop</h2>
          <div className="fgrid">
            <N id="perCan" label="Partner price per can $" value={s.partner_price.per_can} />
            <N id="monthlyCap" label="Cans per partner per month" value={s.partner_price.monthly_cap} hint="0 = no limit" />
          </div>
          <p className="pp-fine">A price change applies to partners who have not ordered yet. Partners who already have a price code keep the old price until that code is recreated.</p>
        </div>
        <div><button type="submit" className="btn btn-primary btn-lg">Save settings</button></div>
      </form>
    </div>
  )
}

import { requireAdmin } from '@/lib/hq-session'
import type { Metadata } from 'next'
import { getTotals, getTopEntrants, dbReady, ENTRIES_PER_DOLLAR, ENTRY_BASIS } from '@/lib/giveaway-db'

// Entrant records require an authenticated staff administrator. No access keys in URLs.
export const metadata: Metadata = { title: 'Giveaway HQ', robots: { index: false, follow: false } }
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const BG = '#06080e'
const CARD = '#0e1421'
const LINE = '#1c2636'
const CYAN = '#00befe'
const MUTE = '#93a1b2'

const money = (n: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n)
const num = (n: number) => new Intl.NumberFormat('en-US').format(n)

function Tile({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div style={{ background: CARD, border: `1px solid ${LINE}`, borderRadius: 16, padding: '20px 22px', flex: '1 1 180px' }}>
      <div style={{ color: MUTE, fontSize: 12, letterSpacing: 2, textTransform: 'uppercase', marginBottom: 10 }}>{label}</div>
      <div style={{ fontWeight: 800, fontSize: 34, color: accent ? CYAN : '#fff', fontVariantNumeric: 'tabular-nums' }}>{value}</div>
    </div>
  )
}

export default async function GiveawayHQ() {
  await requireAdmin('admin')

  if (!dbReady()) {
    return (
      <main style={{ background: BG, minHeight: '100vh', color: '#fff', fontFamily: 'Inter, system-ui, sans-serif', padding: 40 }}>
        <h1 style={{ fontWeight: 800 }}>Giveaway HQ</h1>
        <p style={{ color: MUTE }}>Database not connected. Set <code>DATABASE_URL</code> and redeploy.</p>
      </main>
    )
  }

  const [totals, top] = await Promise.all([getTotals(), getTopEntrants(100)])

  return (
    <main style={{ background: BG, minHeight: '100vh', color: '#fff', fontFamily: 'Inter, system-ui, sans-serif', padding: '32px 28px 80px' }}>
      <div style={{ maxWidth: 1080, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 6 }}>
          <h1 style={{ fontWeight: 800, fontSize: 26, margin: 0 }}>Urus Giveaway HQ</h1>
          <a href="/api/giveaway/export" style={{ color: CYAN, textDecoration: 'none', fontSize: 14, fontWeight: 600, border: `1px solid ${LINE}`, borderRadius: 60, padding: '8px 16px' }}>
            Export CSV (ASP)
          </a>
        </div>
        <div style={{ color: MUTE, fontSize: 13, marginBottom: 22 }}>
          Live ledger from paid Shopify orders · {ENTRIES_PER_DOLLAR} entries per $1 ({ENTRY_BASIS}) · updated on every order/paid webhook
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, marginBottom: 30 }}>
          <Tile label="Total entries" value={num(totals.entries)} accent />
          <Tile label="Entrants" value={num(totals.entrants)} />
          <Tile label="Paid orders" value={num(totals.orders)} />
          <Tile label="Total spend" value={money(totals.spend)} />
        </div>

        <div style={{ background: CARD, border: `1px solid ${LINE}`, borderRadius: 16, overflow: 'hidden' }}>
          <div style={{ padding: '16px 20px', borderBottom: `1px solid ${LINE}`, fontWeight: 700 }}>
            Top entrants
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
              <thead>
                <tr style={{ color: MUTE, textAlign: 'left' }}>
                  <th style={{ padding: '10px 20px', fontWeight: 600 }}>#</th>
                  <th style={{ padding: '10px 20px', fontWeight: 600 }}>Email</th>
                  <th style={{ padding: '10px 20px', fontWeight: 600, textAlign: 'right' }}>Entries</th>
                  <th style={{ padding: '10px 20px', fontWeight: 600, textAlign: 'right' }}>Spend</th>
                  <th style={{ padding: '10px 20px', fontWeight: 600, textAlign: 'right' }}>Orders</th>
                </tr>
              </thead>
              <tbody>
                {top.length === 0 && (
                  <tr><td colSpan={5} style={{ padding: '24px 20px', color: MUTE }}>No paid orders recorded yet.</td></tr>
                )}
                {top.map((e, i) => (
                  <tr key={e.email} style={{ borderTop: `1px solid ${LINE}` }}>
                    <td style={{ padding: '10px 20px', color: MUTE, fontVariantNumeric: 'tabular-nums' }}>{i + 1}</td>
                    <td style={{ padding: '10px 20px' }}>{e.email}</td>
                    <td style={{ padding: '10px 20px', textAlign: 'right', color: CYAN, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{num(e.entries)}</td>
                    <td style={{ padding: '10px 20px', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{money(e.spend)}</td>
                    <td style={{ padding: '10px 20px', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{num(e.orders)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </main>
  )
}

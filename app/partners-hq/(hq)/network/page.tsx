import type { Metadata } from 'next'
import Link from 'next/link'
import { requireAdmin } from '@/lib/hq-session'
import { scopeIds } from '@/lib/hq-admins'
import { getNetwork, networkSales, loadHqSettings, type NetNode } from '@/lib/hq-data'
import { money } from '@/lib/partner-format'

export const metadata: Metadata = { title: 'Network' }
export const dynamic = 'force-dynamic'

function Branch({ nodes, tier }: { nodes: NetNode[]; tier: (k: string) => string }) {
  return (
    <ul>
      {nodes.map((n) => (
        <li key={n.id}>
          <div className="hq-node">
            <Link href={`/partners-hq/partners/${n.id}`}><b>{n.name}</b></Link>
            <span className="pp-muted">{n.code}</span>
            <span className="hq-badge">{tier(n.tier)}</span>
            {n.status === 'paused' && <span className="hq-badge warn">Paused</span>}
            <div className="right">
              <b>{money(n.monthSales)}</b> own sales
              {n.children.length > 0 && <> / {money(networkSales(n))} with team ({n.children.length} direct)</>}
            </div>
          </div>
          {n.children.length > 0 && <Branch nodes={n.children} tier={tier} />}
        </li>
      ))}
    </ul>
  )
}

export default async function NetworkPage() {
  const admin = await requireAdmin()
  const [roots, settings] = await Promise.all([getNetwork(await scopeIds(admin)), loadHqSettings()])
  const tier = (k: string) => settings.tiers.find((t) => t.key === k)?.label ?? k
  return (
    <div className="pp-page">
      <div className="pp-head">
        <div className="pp-kicker cyan">/ Network</div>
        <h1>Who recruited whom</h1>
        <p>Sales are this month. Overrides pay {settings.overrides.l1}% one level up and {settings.overrides.l2}% two levels up, never deeper.</p>
      </div>
      <div className="pp-card">
        {roots.length === 0 ? <p className="pp-empty">No active partners yet.</p> : <div className="hq-tree"><Branch nodes={roots} tier={tier} /></div>}
      </div>
    </div>
  )
}

import { redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { requirePartner } from '@/lib/affiliate-session'
import { getBlueprintState } from '@/lib/partner-blueprint'
import BlueprintSteps from '@/components/partner/BlueprintSteps'

export const metadata: Metadata = { title: 'Blueprint' }
export const dynamic = 'force-dynamic'

export default async function BlueprintPage() {
  const me = await requirePartner()
  if (['athlete_15_v1', 'bixgrow_v1'].includes(String(me.program_version))) redirect('/partners')
  if (me.status !== 'approved') return null
  const bp = await getBlueprintState(me)
  return (
    <div className="pp-page narrow">
      <div className="pp-head">
        <div className="pp-kicker cyan">/ Blueprint</div>
        <h1>Your path to the first payout</h1>
        <p>{bp.doneCount} of {bp.steps.length} steps done</p>
        <div className="pp-segs">{bp.steps.map((s) => <i key={s.key} className={s.done ? 'on' : undefined} />)}</div>
      </div>
      <BlueprintSteps steps={bp.steps} currentKey={bp.currentKey} />
    </div>
  )
}

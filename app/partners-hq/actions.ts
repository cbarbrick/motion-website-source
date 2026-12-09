'use server'
// ── Partner HQ server actions (Phase 8) ──
// Every action re-checks who is calling (requireAdmin) before doing anything, writes an audit
// row, then redirects back with a ?ok= or ?err= message the shell shows as a banner.

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { requireAdmin } from '@/lib/hq-session'
import { audit, scopeIds, saveAdmin, removeAdmin, type HqRole } from '@/lib/hq-admins'
import { approveAffiliate, rejectAffiliate, normalizeCode, codeProblem } from '@/lib/affiliate-applications'
import { sql, getAffiliateByCode } from '@/lib/affiliate-db'
import { canManageApplicant, updatePartner, loadHqSettings, saveHqSettings, markPayoutPaid, adjustCommission } from '@/lib/hq-data'
import { buildContractPayouts } from '@/lib/contract-commissions'
import { buildBixgrowPayouts, buildPayouts, approvePendingCommissions } from '@/lib/affiliate-jobs'
import { resolveFlag, scanFraud } from '@/lib/affiliate-fraud'
import { saveBlueprintSteps } from '@/lib/partner-blueprint'
import { saveClaims, createAnnouncement, setAnnouncementActive, deleteAnnouncement, createResource, deleteResource } from '@/lib/hq-content'

const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim()

// Run the work, then bounce back with a banner. redirect() must be called outside the try.
async function finish(back: string, okMsg: string | ((r: unknown) => string), work: () => Promise<unknown>): Promise<never> {
  let err = ''
  let result: unknown
  try {
    result = await work()
  } catch (e) {
    err = (e as Error).message || 'Something went wrong.'
  }
  revalidatePath('/partners-hq', 'layout')
  revalidatePath('/partners', 'layout')
  const msg = err ? `err=${encodeURIComponent(err)}` : `ok=${encodeURIComponent(typeof okMsg === 'function' ? okMsg(result) : okMsg)}`
  redirect(`${back}${back.includes('?') ? '&' : '?'}${msg}`)
}

// ── applications (admins + managers, managers only inside their network) ──
export async function approveApplication(f: FormData) {
  const admin = await requireAdmin()
  const id = str(f, 'id')
  await finish('/partners-hq/applications', (r) => {
    const x = r as { code: string; codeLive: boolean }
    return x.codeLive ? `${x.code} approved. Their code is live and the welcome email is sent.` : `${x.code} approved without a Shopify code.`
  }, async () => {
    if (!(await canManageApplicant(await scopeIds(admin), id))) throw new Error('That application is outside your network.')
    // Admins may fix the requested code before it goes live.
    const wanted = normalizeCode(f.get('code'))
    if (admin.role === 'admin' && wanted && sql) {
      const cur = (await sql`SELECT code FROM affiliates WHERE id = ${id} AND status = 'pending'`) as { code: string }[]
      if (cur[0] && cur[0].code !== wanted) {
        const problem = codeProblem(wanted)
        if (problem) throw new Error(problem)
        if (await getAffiliateByCode(wanted)) throw new Error(`The code ${wanted} is already taken.`)
        await sql`UPDATE affiliates SET code = ${wanted} WHERE id = ${id} AND status = 'pending'`
      }
    }
    const res = await approveAffiliate(id, { createCode: f.get('skipCode') !== 'on' })
    await audit(admin.email, 'application.approve', id, { code: res.code, codeCreated: res.codeCreated })
    return res
  })
}

export async function rejectApplication(f: FormData) {
  const admin = await requireAdmin()
  const id = str(f, 'id')
  await finish('/partners-hq/applications', 'Application rejected.', async () => {
    if (!(await canManageApplicant(await scopeIds(admin), id))) throw new Error('That application is outside your network.')
    await rejectAffiliate(id)
    await audit(admin.email, 'application.reject', id)
  })
}

// ── partners (admins only) ──
export async function savePartner(f: FormData) {
  const admin = await requireAdmin('admin')
  const id = str(f, 'id')
  await finish(`/partners-hq/partners/${id}`, 'Partner saved.', async () => {
    const settings = await loadHqSettings()
    const change = { tier: str(f, 'tier'), customRate: str(f, 'customRate'), status: str(f, 'status'), recruiterCode: str(f, 'recruiterCode'), w9: f.get('w9') === 'on', notes: str(f, 'notes') }
    await updatePartner(id, change, settings.tiers.map((t) => t.key))
    await audit(admin.email, 'partner.update', id, change)
  })
}

// ── settings (admins only) ──
export async function saveSettings(f: FormData) {
  const admin = await requireAdmin('admin')
  await finish('/partners-hq/settings', 'Settings saved. They apply to new sales from now on.', async () => {
    const current = await loadHqSettings()
    const input = {
      tiers: current.tiers.map((t) => ({ key: t.key, label: str(f, `tier_${t.key}_label`), min: str(f, `tier_${t.key}_min`), rate: str(f, `tier_${t.key}_rate`) })),
      l1: str(f, 'l1'), l2: str(f, 'l2'), cookieDays: str(f, 'cookieDays'), pendingDays: str(f, 'pendingDays'), renewalMonths: str(f, 'renewalMonths'),
      payoutMin: str(f, 'payoutMin'), payoutDay: str(f, 'payoutDay'), customerPct: str(f, 'customerPct'), perCan: str(f, 'perCan'), monthlyCap: str(f, 'monthlyCap'),
    }
    await saveHqSettings(input)
    await audit(admin.email, 'settings.update', null, input)
  })
}

// ── payouts (admins only) ──
export async function runPayoutBatch() {
  const admin = await requireAdmin('admin')
  await finish('/partners-hq/payouts', (r) => {
    const x = r as { payouts: unknown[]; held: unknown[] }
    return `Batch built: ${x.payouts.length} to pay, ${x.held.length} held.`
  }, async () => {
    await approvePendingCommissions()
    const res = await buildPayouts()
    const imported = await buildBixgrowPayouts()
    res.payouts.push(...imported.map(r => ({ affiliateId: String(r.affiliate_id), amount: Number(r.amount) })))
    const contract = await buildContractPayouts()
    res.payouts.push(...contract.map(r => ({ affiliateId: String(r.affiliate_id), amount: Number(r.amount) })))
    await audit(admin.email, 'payout.batch', res.period, { paid: res.payouts.length, held: res.held.length })
    return res
  })
}

export async function markPaid(f: FormData) {
  const admin = await requireAdmin('admin')
  const id = Number(str(f, 'id'))
  await finish('/partners-hq/payouts', 'Marked as paid.', async () => {
    await markPayoutPaid(id, admin.email, str(f, 'note'))
    await audit(admin.email, 'payout.paid', String(id), { note: str(f, 'note') })
  })
}

// ── ledger (admins only) ──
export async function adjustLedger(f: FormData) {
  const admin = await requireAdmin('admin')
  const id = Number(str(f, 'id'))
  const action = str(f, 'action') === 'set' ? 'set' : 'reverse'
  await finish(str(f, 'back') || '/partners-hq/ledger', action === 'set' ? 'Commission adjusted.' : 'Commission reversed.', async () => {
    await adjustCommission(id, action, action === 'set' ? Number(str(f, 'amount')) : null, str(f, 'reason'))
    await audit(admin.email, `commission.${action}`, String(id), { amount: str(f, 'amount'), reason: str(f, 'reason') })
  })
}

// ── fraud flags (admins only) ──
export async function resolveFlagAction(f: FormData) {
  const admin = await requireAdmin('admin')
  const id = Number(str(f, 'id'))
  const outcome = str(f, 'outcome') === 'confirmed' ? 'confirmed' : 'cleared'
  await finish('/partners-hq/flags', (r) => (outcome === 'cleared' ? 'Flag cleared. The commission can clear as normal.' : `Fraud confirmed. ${(r as { reversed: number }).reversed} commission row(s) reversed.`), async () => {
    const res = await resolveFlag(id, outcome, admin.email)
    await audit(admin.email, `flag.${outcome}`, String(id), res)
    return res
  })
}

export async function runFraudScan() {
  const admin = await requireAdmin('admin')
  await finish('/partners-hq/flags', (r) => `Scan finished: ${(r as { raised: number }).raised} pattern(s) found.`, async () => {
    const res = await scanFraud()
    await audit(admin.email, 'flag.scan', null, res)
    return res
  })
}

// ── content (admins only) ──
export async function saveBlueprint(f: FormData) {
  const admin = await requireAdmin('admin')
  await finish('/partners-hq/content', 'Blueprint saved. Partners see it now.', async () => {
    const steps = await saveBlueprintSteps(JSON.parse(str(f, 'steps') || '[]'))
    await audit(admin.email, 'content.blueprint', null, { steps: steps.length })
  })
}

export async function saveClaimsAction(f: FormData) {
  const admin = await requireAdmin('admin')
  await finish('/partners-hq/content?tab=claims', 'Claims and rules saved.', async () => {
    await saveClaims(str(f, 'can'), str(f, 'never'))
    await audit(admin.email, 'content.claims')
  })
}

export async function postAnnouncement(f: FormData) {
  const admin = await requireAdmin('admin')
  await finish('/partners-hq/content?tab=announcements', 'Announcement posted.', async () => {
    await createAnnouncement(str(f, 'title'), str(f, 'body'), admin.email)
    await audit(admin.email, 'content.announce', str(f, 'title'))
  })
}

export async function toggleAnnouncement(f: FormData) {
  const admin = await requireAdmin('admin')
  await finish('/partners-hq/content?tab=announcements', 'Updated.', async () => {
    if (str(f, 'op') === 'delete') await deleteAnnouncement(Number(str(f, 'id')))
    else await setAnnouncementActive(Number(str(f, 'id')), str(f, 'op') === 'show')
    await audit(admin.email, `content.announce.${str(f, 'op')}`, str(f, 'id'))
  })
}

export async function addResource(f: FormData) {
  const admin = await requireAdmin('admin')
  await finish('/partners-hq/content?tab=resources', 'Resource added.', async () => {
    const kind = str(f, 'kind') === 'file' ? 'file' : 'link'
    await createResource({
      kind, title: str(f, 'title'), description: str(f, 'description'), folder: str(f, 'folder'), url: str(f, 'url'),
      storagePath: str(f, 'storagePath') || null, mime: str(f, 'mime') || null, size: Number(str(f, 'size')) || null,
    })
    await audit(admin.email, 'content.resource.add', str(f, 'title'))
  })
}

export async function removeResource(f: FormData) {
  const admin = await requireAdmin('admin')
  await finish('/partners-hq/content?tab=resources', 'Resource removed.', async () => {
    await deleteResource(Number(str(f, 'id')))
    await audit(admin.email, 'content.resource.remove', str(f, 'id'))
  })
}

// ── access (admins only) ──
export async function saveAccess(f: FormData) {
  const admin = await requireAdmin('admin')
  await finish('/partners-hq/access', 'Access saved.', async () => {
    const role: HqRole = str(f, 'role') === 'admin' ? 'admin' : 'manager'
    let scope: string | null = null
    if (role === 'manager') {
      const partner = await getAffiliateByCode(normalizeCode(f.get('networkCode')))
      if (!partner) throw new Error('Enter the code of the partner whose network this manager looks after.')
      scope = partner.id as string
    }
    await saveAdmin({ email: str(f, 'email'), role, scopeAffiliateId: scope, name: str(f, 'name') })
    await audit(admin.email, 'access.save', str(f, 'email').toLowerCase(), { role, scope })
  })
}

export async function removeAccess(f: FormData) {
  const admin = await requireAdmin('admin')
  await finish('/partners-hq/access', 'Access removed.', async () => {
    await removeAdmin(str(f, 'email'))
    await audit(admin.email, 'access.remove', str(f, 'email').toLowerCase())
  })
}

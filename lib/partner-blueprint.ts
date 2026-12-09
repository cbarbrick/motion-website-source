// ── MOTION Partner blueprint (Phase 7) ──
// The step-by-step path a new partner follows. Some steps tick themselves off from real data
// (approved code, sales, a recruit, a partner-price order); the rest the partner marks done.
// Copy rule: only approved claims — never "no crash" / "no jitters".

import { sql, ensureAffiliateSchema, getAffiliateSettings, setAffiliateSetting } from './affiliate-db'

export interface BlueprintStep {
  key: string
  title: string
  summary: string
  points: string[]
  auto: boolean // completes from data, not by hand
  cta?: { label: string; href: string }
}

export const BLUEPRINT_STEPS: BlueprintStep[] = [
  {
    key: 'install',
    title: 'Add the app to your home screen',
    summary: 'One tap, then MOTION Partner opens like any other app.',
    points: [
      'iPhone: open this page in Safari, tap Share, then Add to Home Screen.',
      'Android: tap the menu, then Install app or Add to Home screen.',
      'Open it from the icon and you stay signed in.',
    ],
    auto: false,
  },
  {
    key: 'code',
    title: 'Grab your code and link',
    summary: 'Put the link in your bio. Say the code in your videos.',
    points: [
      'Your link tracks the sale even if the customer never types the code.',
      'Your code works at checkout for people who hear it instead of clicking.',
      'Add the link to your Instagram and TikTok bio today.',
    ],
    auto: true,
    cta: { label: 'Open links and code', href: '/partners/links' },
  },
  {
    key: 'post',
    title: 'Post your first video',
    summary: 'Three hooks that work, plus the claims you can use.',
    points: [
      'Hook: What is actually in my pouch (zero nicotine).',
      'Hook: My focus setup before a long session.',
      'Hook: Three flavors, ranked.',
      'Claims you can use: nicotine-free, eight active ingredients, 40mg natural caffeine per pouch.',
      'Add #ad to every post. Never say "no crash" or "no jitters".',
    ],
    auto: false,
  },
  {
    key: 'stash',
    title: 'Order your stash at the partner price',
    summary: 'Keep product on hand so you always have something to film.',
    points: [
      'Partners buy every flavor at the partner price in the shop.',
      'Your own orders do not earn commission or count toward your tier.',
    ],
    auto: true,
    cta: { label: 'Open the partner shop', href: '/partners/shop' },
  },
  {
    key: 'sales5',
    title: 'Make your first five sales',
    summary: 'Five sales proves the content works. Then do more of what worked.',
    points: [
      'Post at least three times in your first week.',
      'Pin your best video and keep the link in your bio.',
      'Check Sales to see which days bring orders.',
    ],
    auto: true,
    cta: { label: 'See your sales', href: '/partners/sales' },
  },
  {
    key: 'recruit',
    title: 'Recruit your first creator',
    summary: 'Earn on the sales your team makes.',
    points: [
      'Send your recruit link to a creator you would vouch for.',
      'When they are approved they join your team for good.',
      'You earn only when they make real sales. Joining is always free.',
    ],
    auto: true,
    cta: { label: 'Open my team', href: '/partners/team' },
  },
]

// Steps whose completion comes from real data. The KEY is what ties a step to its rule, so an
// admin can reword these steps freely but a step only self-completes if it keeps one of these keys.
export const AUTO_KEYS: Record<string, string> = {
  code: 'when the partner is approved',
  stash: 'after their first partner-price order',
  sales5: 'after five sales',
  recruit: 'when a creator they recruited is approved',
}

const text = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max)

// Clean an admin-edited step list: unique slug keys, trimmed copy, safe internal links only.
export function sanitizeSteps(input: unknown): BlueprintStep[] {
  if (!Array.isArray(input)) throw new Error('The blueprint must be a list of steps.')
  const seen = new Set<string>()
  const out: BlueprintStep[] = []
  for (const raw of input.slice(0, 20) as Record<string, unknown>[]) {
    const title = text(raw?.title, 80)
    if (!title) continue
    let key = text(raw?.key, 40).toLowerCase().replace(/[^a-z0-9_-]/g, '') || title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'step'
    while (seen.has(key)) key += '-2'
    seen.add(key)
    const points = (Array.isArray(raw?.points) ? raw.points : String(raw?.points ?? '').split('\n')).map((p) => text(p, 240)).filter(Boolean).slice(0, 12)
    const cta = raw?.cta as { label?: unknown; href?: unknown } | undefined
    const href = text(cta?.href, 120)
    out.push({
      key, title, summary: text(raw?.summary, 160), points, auto: key in AUTO_KEYS,
      ...(text(cta?.label, 40) && /^\/partners(\/[a-z-]*)?$/.test(href) ? { cta: { label: text(cta?.label, 40), href } } : {}),
    })
  }
  if (!out.length) throw new Error('Add at least one step.')
  return out
}

export async function getBlueprintSteps(): Promise<BlueprintStep[]> {
  try {
    const saved = (await getAffiliateSettings()).blueprint
    if (Array.isArray(saved) && saved.length) return sanitizeSteps(saved)
  } catch { /* defaults */ }
  return BLUEPRINT_STEPS
}

export async function saveBlueprintSteps(input: unknown): Promise<BlueprintStep[]> {
  const steps = sanitizeSteps(input)
  await setAffiliateSetting('blueprint', steps)
  return steps
}

export interface BlueprintState { steps: (BlueprintStep & { done: boolean })[]; doneCount: number; currentKey: string | null }

export async function getBlueprintState(a: Record<string, unknown>): Promise<BlueprintState> {
  const done = new Set<string>()
  if (sql) {
    await ensureAffiliateSchema()
    const id = a.id as string
    const manual = (await sql`SELECT step FROM affiliate_blueprint_progress WHERE affiliate_id = ${id}`) as { step: string }[]
    manual.forEach((r) => done.add(r.step))
    const auto = (await sql`
      SELECT
        (SELECT COUNT(*) FROM affiliate_commissions WHERE affiliate_id = ${id} AND kind = 'sale' AND reversed_at IS NULL) AS sales,
        (SELECT COUNT(*) FROM affiliates WHERE recruiter_id = ${id} AND status = 'approved') AS recruits,
        (SELECT COUNT(*) FROM affiliate_stash_orders WHERE affiliate_id = ${id}) AS stash
    `) as Record<string, unknown>[]
    if (a.status === 'approved') done.add('code')
    if (Number(auto[0].sales) >= 5) done.add('sales5')
    if (Number(auto[0].recruits) >= 1) done.add('recruit')
    if (Number(auto[0].stash) >= 1) done.add('stash')
  }
  const steps = (await getBlueprintSteps()).map((s) => ({ ...s, done: done.has(s.key) }))
  return { steps, doneCount: steps.filter((s) => s.done).length, currentKey: steps.find((s) => !s.done)?.key ?? null }
}

export async function setBlueprintStep(affiliateId: string, key: string, done: boolean): Promise<void> {
  if (!sql) throw new Error('DB not configured')
  if (!(await getBlueprintSteps()).some((s) => s.key === key)) throw new Error('unknown step')
  await ensureAffiliateSchema()
  if (done) {
    await sql`INSERT INTO affiliate_blueprint_progress (affiliate_id, step) VALUES (${affiliateId}, ${key}) ON CONFLICT DO NOTHING`
  } else {
    await sql`DELETE FROM affiliate_blueprint_progress WHERE affiliate_id = ${affiliateId} AND step = ${key}`
  }
}

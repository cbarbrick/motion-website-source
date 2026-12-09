import { CONTRACT_PROGRAM } from './athlete-terms'
import { standardConsent } from './standard-affiliate'
import { STANDARD_SOURCE } from './standard-affiliate-terms'
import { requirePartnershipAcknowledgment } from './partnership-acknowledgment'
// ── MOTION Affiliate applications (Phase 6) — apply, approve, reject ──
// Standard signup is approved automatically at 15%. Email verification activates signed terms.
// The legacy approval function below remains available only for older non-contract programs.

import { sql, ensureAffiliateSchema, createAffiliate, getAffiliateByCode, getAffiliateByEmail, getAffiliateById, getAffiliateSettings } from './affiliate-db'
import { FALLBACK_SETTINGS, resolveSaleRate, type ProgramSettings } from './affiliate-commissions'
import { createAffiliateDiscountCode, shopifyAdminReady } from './shopify-admin'
import { sendAffiliateEmail, standardSignupEmail, welcomeEmail, newRecruitEmail, type EmailResult } from './affiliate-email'
import { sendOnce } from './affiliate-notify'

export const AUDIENCE_OPTIONS = ['Under 1K', '1K - 10K', '10K - 50K', '50K - 250K', '250K+'] as const

// Codes a partner can never take: live promo codes, and "STEVE" (the /steve attribution cookie).
const RESERVED_CODES = new Set(['STEVE', 'ALLIN', 'MOTION', 'LOCKIN40', 'COMEBACK10', 'RESTOCK15', 'WELCOMEBACK20', 'ADMIN', 'TEST'])
const RESERVED_PREFIXES = ['MIXBOX', 'BOXFIRST']

export const CODE_RE = /^[A-Z0-9]{3,20}$/
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

export interface ApplicationInput {
  firstName?: unknown
  lastName?: unknown
  email?: unknown
  phone?: unknown
  code?: unknown
  instagram?: unknown
  tiktok?: unknown
  audience?: unknown
  about?: unknown
  ref?: unknown // recruiter's code, from the recruit link
  agree?: unknown
  applicationVersion?: unknown
  signature?: unknown
  adult?: unknown
  electronicConsent?: unknown
  extensionConsent?: unknown
  partnershipAcknowledged?: unknown
  partnershipDocumentVersion?: unknown
  partnershipDocumentHash?: unknown
}

export type ApplyResult =
  | { ok: true; id: string; recruiterCode: string | null }
  | { ok: false; field: string; error: string }

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const handle = (v: unknown) => str(v, 60).replace(/^@+/, '').replace(/\s+/g, '')

export function normalizeCode(v: unknown): string {
  return str(v, 40).toUpperCase().replace(/[^A-Z0-9]/g, '')
}

export function codeProblem(code: string): string | null {
  if (!CODE_RE.test(code)) return 'Your code must be 3 to 20 letters or numbers.'
  if (RESERVED_CODES.has(code) || RESERVED_PREFIXES.some((p) => code.startsWith(p))) return 'That code is not available. Try another.'
  return null
}

export async function submitApplication(input: ApplicationInput): Promise<ApplyResult> {
  if (!sql) throw new Error('DB not configured')
  await ensureAffiliateSchema()

  const firstName = str(input.firstName, 60)
  const lastName = str(input.lastName, 60)
  const email = str(input.email, 160).toLowerCase()
  const phone = str(input.phone, 30)
  const code = normalizeCode(input.code)
  const instagram = handle(input.instagram)
  const tiktok = handle(input.tiktok)
  const audience = str(input.audience, 30)
  const about = str(input.about, 1000)

  if (!firstName) return { ok: false, field: 'firstName', error: 'Add your first name.' }
  if (!lastName) return { ok: false, field: 'lastName', error: 'Add your last name.' }
  if (!EMAIL_RE.test(email)) return { ok: false, field: 'email', error: 'Add a valid email address.' }
  const problem = codeProblem(code)
  if (problem) return { ok: false, field: 'code', error: problem }
  if (!instagram && !tiktok) return { ok: false, field: 'instagram', error: 'Add your Instagram or TikTok handle.' }
  if (audience && !(AUDIENCE_OPTIONS as readonly string[]).includes(audience)) return { ok: false, field: 'audience', error: 'Pick an audience size.' }
  if (input.agree !== true) return { ok: false, field: 'agree', error: 'Please confirm the program rules to apply.' }

  let consent
  try { consent = standardConsent(input as unknown as Record<string, unknown>, `${firstName} ${lastName}`) }
  catch (error) { return { ok: false, field: 'signature', error: (error as Error).message } }

  let partnershipAcknowledgment
  try { partnershipAcknowledgment = requirePartnershipAcknowledgment(input as unknown as Record<string, unknown>) }
  catch (error) { return { ok: false, field: 'partnershipAcknowledgment', error: (error as Error).message } }

  if (await getAffiliateByEmail(email)) {
    return { ok: false, field: 'email', error: 'There is already an application for this email. Sign in to check its status.' }
  }
  if (await getAffiliateByCode(code)) return { ok: false, field: 'code', error: 'That code is taken. Try another.' }

  // Recruit link: only an approved partner can be a recruiter. A bad or stale ref is ignored.
  let recruiter: Record<string, unknown> | null = null
  const ref = normalizeCode(input.ref)
  if (ref) {
    const r = await getAffiliateByCode(ref)
    if (r && r.status === 'approved') recruiter = r
  }

  let id: string
  try {
    id = await createAffiliate({
      code, email, firstName, lastName, phone, instagram, tiktok, audience, about,
      agreedTerms: true, programVersion: CONTRACT_PROGRAM, sourceProgram: STANDARD_SOURCE,
      applicationConsent: { ...consent, partnershipAcknowledgment }, customRate: 15,
      recruiterId: (recruiter?.id as string | undefined) ?? null,
      status: 'approved',
    })
  } catch (e) {
    // Two applications racing for the same email/code — the UNIQUE constraints catch it.
    if (/unique|duplicate/i.test((e as Error).message)) {
      return { ok: false, field: 'code', error: 'That email or code was just taken. Try again.' }
    }
    throw e
  }

  const recruiterCode = (recruiter?.code as string | undefined) ?? null
  // Emails are best-effort: a mail failure must never lose the application.
  await Promise.allSettled([
    sendAffiliateEmail(standardSignupEmail(email, firstName)),
  ])
  return { ok: true, id, recruiterCode }
}

async function loadSettings(): Promise<ProgramSettings> {
  const raw = (await getAffiliateSettings()) as Partial<ProgramSettings>
  return { ...FALLBACK_SETTINGS, ...raw }
}

export interface ApproveResult {
  id: string
  code: string
  alreadyApproved: boolean
  codeCreated: boolean // a Shopify discount code was created by this call
  codeLive: boolean // the partner has a Shopify code on record
  email: EmailResult | null
}

// Approve a pending application. By default this creates the partner's Shopify discount code
// first (so nobody is approved without one); pass createCode:false to approve without touching
// Shopify — e.g. when the code was already made by hand. Idempotent: re-approving does nothing.
export async function approveAffiliate(id: string, opts: { createCode?: boolean } = {}): Promise<ApproveResult> {
  if (!sql) throw new Error('DB not configured')
  await ensureAffiliateSchema()
  const a = await getAffiliateById(id)
  if (!a) throw new Error('affiliate not found')
  if (a.program_version === CONTRACT_PROGRAM) throw new Error('Complete and sign the agreement, then activate it from the contract review page.')
  const code = a.code as string
  let hasCode = !!(a.shopify_price_rule_id || a.shopify_discount_code_id)
  if (a.status === 'approved') {
    return { id, code, alreadyApproved: true, codeCreated: false, codeLive: hasCode, email: null }
  }
  if (a.status !== 'pending') throw new Error(`cannot approve an affiliate with status "${a.status}"`)

  const settings = await loadSettings()
  let codeCreated = false
  if ((opts.createCode ?? true) && !hasCode) {
    if (!shopifyAdminReady()) {
      throw new Error('Shopify Admin is not configured (SHOPIFY_ADMIN_CLIENT_ID / _SECRET). Set it, or approve with createCode:false.')
    }
    const made = await createAffiliateDiscountCode({ code, percentage: settings.customer_discount.pct })
    // Column names predate the Admin GraphQL model: price_rule_id holds the DiscountCodeNode gid
    // (what deleteDiscount takes), discount_code_id the redeem-code gid.
    await sql`UPDATE affiliates SET shopify_price_rule_id = ${made.discountId}, shopify_discount_code_id = ${made.codeId} WHERE id = ${id}`
    codeCreated = true
    hasCode = true
  }

  await sql`UPDATE affiliates SET status = 'approved', approved_at = now() WHERE id = ${id} AND status = 'pending'`

  const commissionPct = resolveSaleRate({ tier: a.tier as string, custom_rate: a.custom_rate as number | null }, settings)
  const email = await sendAffiliateEmail(
    welcomeEmail({
      to: a.email as string,
      firstName: (a.first_name as string) || '',
      code,
      commissionPct,
      customerPct: settings.customer_discount.pct,
      codeLive: hasCode,
    }),
  )
  if (a.recruiter_id) {
    const recruiter = await getAffiliateById(a.recruiter_id as string)
    if (recruiter?.status === 'approved' && recruiter.program_version !== CONTRACT_PROGRAM) {
      await sendOnce(recruiter.id as string, 'new_recruit', id, () =>
        newRecruitEmail(recruiter.email as string, (recruiter.first_name as string) || '', (a.first_name as string) || code, settings.overrides.l1))
    }
  }
  return { id, code, alreadyApproved: false, codeCreated, codeLive: hasCode, email }
}

export async function rejectAffiliate(id: string): Promise<void> {
  if (!sql) throw new Error('DB not configured')
  await ensureAffiliateSchema()
  const rows = (await sql`UPDATE affiliates SET status = 'rejected' WHERE id = ${id} AND status = 'pending' RETURNING id`) as unknown[]
  if (!rows.length) throw new Error('no pending application with that id')
}

// Applications for the admin view (PII — only ever returned behind the admin key).
export async function listApplications(status = 'pending') {
  if (!sql) return []
  await ensureAffiliateSchema()
  return (await sql`
    SELECT a.id, a.code, a.email, a.first_name, a.last_name, a.phone, a.instagram, a.tiktok, a.audience, a.about,
           a.status, a.tier, a.created_at, a.approved_at, r.code AS recruiter_code
    FROM affiliates a LEFT JOIN affiliates r ON r.id = a.recruiter_id
    WHERE a.status = ${status}
    ORDER BY a.created_at DESC
  `) as Record<string, unknown>[]
}

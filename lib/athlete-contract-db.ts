import { randomUUID } from 'node:crypto'
import { sql, ensureAffiliateSchema, getAffiliateById } from './affiliate-db'
import { CONTRACT_PROGRAM, CONTRACT_VERSION, cleanName, digest, renderContract, validateDetails, type ContractDetails } from './athlete-contract'

type Row = Record<string, unknown>
export async function getAgreement(affiliateId: string): Promise<Row | null> {
  if (!sql) return null
  await ensureAffiliateSchema()
  return (await sql`SELECT *, (partnership_end_at IS NOT NULL AND partnership_end_at <= now()) AS term_expired FROM affiliate_agreements WHERE affiliate_id = ${affiliateId}`)[0] ?? null
}
export async function agreementEvents(affiliateId: string): Promise<Row[]> {
  if (!sql) return []
  await ensureAffiliateSchema()
  return sql`SELECT kind, detail, created_at FROM affiliate_agreement_events WHERE affiliate_id = ${affiliateId} ORDER BY created_at DESC`
}

export async function prepareAgreement(id: string, input: Record<string, unknown>, actor: string) {
  if (!sql) throw new Error('Database unavailable.')
  await ensureAffiliateSchema()
  const a = await getAffiliateById(id)
  if (!a?.application_consent) throw new Error('The applicant must submit and sign the current application first.')
  if (!a || a.program_version !== CONTRACT_PROGRAM || a.status !== 'pending') throw new Error('A pending new-program application is required.')
  const details = validateDetails(input)
  const document = renderContract(a, details)
  const rows = await sql`INSERT INTO affiliate_agreements (id, affiliate_id, version, document, document_hash, details)
    VALUES (${randomUUID()}, ${id}, ${CONTRACT_VERSION}, ${document}, ${digest(document)}, ${JSON.stringify(details)}::jsonb)
    ON CONFLICT (affiliate_id) DO UPDATE SET document = EXCLUDED.document, document_hash = EXCLUDED.document_hash, details = EXCLUDED.details
    WHERE affiliate_agreements.state = 'draft'
    RETURNING id`
  if (!rows.length) throw new Error('A signed or issued agreement cannot be overwritten.')
  await sql`INSERT INTO affiliate_agreement_events (affiliate_id, kind, actor, detail) VALUES (${id}, 'draft_prepared', ${actor}, ${JSON.stringify({ hash: digest(document) })}::jsonb)`
}

export async function issueAgreement(id: string, hash: string, signature: string, authorized: boolean, actor: string) {
  if (!sql) throw new Error('Database unavailable.')
  const a = await getAgreement(id)
  if (!a || a.document_hash !== hash || a.state !== 'draft') throw new Error('Reload and review the current draft before signing.')
  const d = a.details as ContractDetails
  if (!authorized || cleanName(signature) !== cleanName(d.representative)) throw new Error('The authorized representative must type their full name and confirm authority to sign.')
  const stamp = JSON.stringify({ name: signature.trim(), title: d.title, accountEmail: actor, at: new Date().toISOString(), hash, consent: true })
  const result = await sql`WITH signed AS (
    UPDATE affiliate_agreements SET company_signature = ${stamp}::jsonb, state = 'offered'
    WHERE affiliate_id = ${id} AND state = 'draft' AND document_hash = ${hash}
      AND EXISTS (SELECT 1 FROM affiliates WHERE id = ${id} AND status = 'pending') RETURNING affiliate_id
  ) INSERT INTO affiliate_agreement_events (affiliate_id, kind, actor, detail)
    SELECT affiliate_id, 'offered', ${actor}, ${stamp}::jsonb FROM signed RETURNING id`
  if (!result.length) throw new Error('This draft changed. Reload before signing.')
}

export async function signAgreement(id: string, input: Record<string, unknown>, evidence: { userAgent: string }) {
  if (!sql) throw new Error('Database unavailable.')
  const a = await getAgreement(id)
  const partner = await getAffiliateById(id)
  if (!a || !partner || a.state !== 'offered' || a.document_hash !== input.hash) throw new Error('Reload and review your current agreement before signing.')
  const name = `${partner.first_name} ${partner.last_name}`
  if (input.agree !== true || input.electronicConsent !== true || input.extensionConsent !== true || input.adult !== true ||
    typeof input.signature !== 'string' || cleanName(input.signature) !== cleanName(name)) throw new Error('Your full legal name and all four confirmations are required.')
  const stamp = JSON.stringify({ name: input.signature.trim(), email: partner.email, at: new Date().toISOString(), hash: a.document_hash, version: a.version, ...evidence, consent: true, extensionConsent: true, adult: true })
  const result = await sql`WITH signed AS (
    UPDATE affiliate_agreements SET athlete_signature = ${stamp}::jsonb, state = 'signed'
    WHERE affiliate_id = ${id} AND state = 'offered' AND document_hash = ${String(input.hash)}
      AND company_signature IS NOT NULL AND EXISTS (SELECT 1 FROM affiliates WHERE id = ${id} AND status = 'pending') RETURNING affiliate_id
  ) INSERT INTO affiliate_agreement_events (affiliate_id, kind, actor, detail)
    SELECT affiliate_id, 'athlete_signed', ${String(partner.email)}, ${stamp}::jsonb FROM signed RETURNING id`
  if (!result.length) throw new Error('This agreement is no longer available to sign.')
}

export async function activateAgreement(id: string, ready: boolean, actor: string, now = new Date()) {
  if (!sql || !ready) throw new Error('Confirm product receipt and a successful full-price referral tracking check before activation.')
  const start = new Date(now); start.setUTCHours(0, 0, 0, 0)
  const end = new Date(start.getTime() + 30 * 86400000) // exclusive; Day 30 ends immediately before this
  const commissionEnd = new Date(end.getTime() + 30 * 86400000)
  const result = await sql`WITH active AS (
    UPDATE affiliate_agreements SET state = 'active', activated_at = ${now.toISOString()}, initial_term_end_at = ${end.toISOString()}, partnership_end_at = ${end.toISOString()}
    WHERE affiliate_id = ${id} AND state = 'signed' AND company_signature IS NOT NULL AND athlete_signature IS NOT NULL
      AND EXISTS (SELECT 1 FROM affiliates WHERE id = ${id} AND status = 'pending') RETURNING id, affiliate_id
  ), partner AS (
    UPDATE affiliates SET status = 'approved', approved_at = ${now.toISOString()}, custom_rate = 15 WHERE id IN (SELECT affiliate_id FROM active) RETURNING id
  ), period AS (
    INSERT INTO affiliate_commission_periods (agreement_id, starts_at, ends_at, source)
    SELECT id, ${now.toISOString()}::timestamptz, ${commissionEnd.toISOString()}::timestamptz, 'partnership' FROM active RETURNING id
  ) INSERT INTO affiliate_agreement_events (affiliate_id, kind, actor, detail)
    SELECT affiliate_id, 'activated', ${actor}, ${JSON.stringify({ start: now.toISOString(), initialEnd: end.toISOString(), commissionEnd: commissionEnd.toISOString(), readinessConfirmed: true })}::jsonb FROM active RETURNING id`
  if (!result.length) throw new Error('Activation requires a pending application and both signatures.')
}

export async function extendAgreement(id: string, until: string, noticeConfirmed: boolean, actor: string) {
  if (!sql || !noticeConfirmed) throw new Error('Give written notice to the athlete and confirm it before recording an extension.')
  const agreement = await getAgreement(id)
  if (!agreement || agreement.version !== CONTRACT_VERSION || agreement.state !== 'active' || !agreement.athlete_signature) throw new Error('Only an active agreement with the signed extension clause may be extended.')
  if (until === 'indefinite' && agreement.partnership_end_at === null) throw new Error('This partnership already continues indefinitely.')
  const oldEnd = agreement.partnership_end_at ? new Date(String(agreement.partnership_end_at)).getTime() : null
  if (oldEnd !== null && oldEnd <= Date.now()) throw new Error('This term has ended. A new signed partnership is required; an extension cannot be backdated.')
  const end = until === 'indefinite' ? null : new Date(`${until}T00:00:00.000Z`).getTime() + 86400000
  if (end !== null && (!Number.isFinite(end) || end <= Date.now() || oldEnd === null || end <= oldEnd)) throw new Error('Choose a later end date or indefinite continuation.')
  const endIso = end === null ? null : new Date(end).toISOString()
  const commissionEnd = end === null ? null : new Date(end + 30 * 86400000).toISOString()
  const rows = await sql`WITH changed AS (
    UPDATE affiliate_agreements SET partnership_end_at = ${endIso}::timestamptz
    WHERE affiliate_id = ${id} AND state = 'active'
      AND partnership_end_at IS NOT DISTINCT FROM ${agreement.partnership_end_at as string | null}::timestamptz RETURNING id, affiliate_id
  ), periods AS (
    UPDATE affiliate_commission_periods SET ends_at = ${commissionEnd}::timestamptz WHERE agreement_id IN (SELECT id FROM changed) AND source = 'partnership' RETURNING id
  ) INSERT INTO affiliate_agreement_events (affiliate_id, kind, actor, detail)
    SELECT affiliate_id, 'commission_only_extended', ${actor}, ${JSON.stringify({ until: endIso, writtenNoticeConfirmed: true })}::jsonb FROM changed RETURNING id`
  if (!rows.length) throw new Error('The agreement changed. Reload before extending.')
}

// Paid-ad/new organic use creates a separate interval so resumption never credits an inactive gap.
export async function recordPromotionalUse(id: string, date: string, note: string, actor: string) {
  if (!sql) throw new Error('Database unavailable.')
  const a = await getAgreement(id)
  const start = new Date(`${date}T00:00:00Z`)
  if (!a?.activated_at || start.getTime() < new Date(String(a.activated_at)).setUTCHours(0, 0, 0, 0) || !Number.isFinite(start.getTime()) || start.getTime() > Date.now() || note.trim().length < 5) throw new Error('Record the actual use date and identify the content/campaign.')
  const end = new Date(start.getTime() + 31 * 86400000)
  await sql`WITH period AS (
    INSERT INTO affiliate_commission_periods (agreement_id, starts_at, ends_at, source)
    VALUES (${String(a.id)}, ${start.toISOString()}, ${end.toISOString()}, 'promotional_use') RETURNING id
  ) INSERT INTO affiliate_agreement_events (affiliate_id, kind, actor, detail)
    VALUES (${id}, 'promotional_use', ${actor}, ${JSON.stringify({ date, note: note.trim().slice(0, 1500), commissionEnd: end.toISOString() })}::jsonb)`
}

export async function endAgreement(id: string, date: string, noticeConfirmed: boolean, actor: string) {
  if (!sql || !noticeConfirmed) throw new Error('Confirm written termination notice first.')
  const a = await getAgreement(id)
  const end = new Date(`${date}T00:00:00Z`).getTime() + 86400000
  if (!a?.activated_at || a.state !== 'active' || !Number.isFinite(end) || end < Date.now() + 7 * 86400000) throw new Error('Choose the last day after at least seven full days of notice. Contact MOTION administration for a mutually agreed or for-cause earlier termination.')
  if (a.partnership_end_at && end > new Date(String(a.partnership_end_at)).getTime()) throw new Error('Termination cannot extend the existing term.')
  const commissionEnd = new Date(end + 30 * 86400000).toISOString()
  const changed = await sql`WITH ended AS (
    UPDATE affiliate_agreements SET state = 'ended', partnership_end_at = ${new Date(end).toISOString()}
    WHERE affiliate_id = ${id} AND state = 'active' RETURNING id, affiliate_id
  ), periods AS (
    UPDATE affiliate_commission_periods SET ends_at = ${commissionEnd} WHERE source = 'partnership' AND agreement_id IN (SELECT id FROM ended) RETURNING id
  ) INSERT INTO affiliate_agreement_events (affiliate_id, kind, actor, detail)
    SELECT affiliate_id, 'termination_recorded', ${actor}, ${JSON.stringify({ lastDay: date, commissionEnd, writtenNoticeConfirmed: true })}::jsonb FROM ended RETURNING id`
  if (!changed.length) throw new Error('The partnership changed. Reload before recording termination.')
}

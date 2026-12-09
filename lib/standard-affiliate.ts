import { randomUUID } from 'node:crypto'
import { sql, ensureAffiliateSchema, getAffiliateById } from './affiliate-db'
import { cleanName, digest, CONTRACT_PROGRAM } from './athlete-contract'
import { STANDARD_SOURCE, STANDARD_TERMS, STANDARD_VERSION } from './standard-affiliate-terms'

export function standardConsent(input: Record<string, unknown>, name: string) {
  if (input.applicationVersion !== STANDARD_VERSION) throw new Error('Reload and review the current affiliate terms before signing.')
  if (input.agree !== true || input.adult !== true || input.electronicConsent !== true || input.extensionConsent !== true ||
      typeof input.signature !== 'string' || input.signature.length > 120 || cleanName(input.signature) !== cleanName(name)) {
    throw new Error('Your full legal name and all four confirmations are required.')
  }
  return { version: STANDARD_VERSION, signature: input.signature.trim(), signedAt: new Date().toISOString(),
    hash: digest(STANDARD_TERMS), terms: STANDARD_TERMS, agree: true, adult: true, electronicConsent: true, extensionConsent: true }
}

// Explicit owner/admin approval for an older application. Never carries its signature over.
export async function approveStandardApplicant(id: string, actor: string) {
  if (!sql) throw new Error('Database unavailable.')
  await ensureAffiliateSchema()
  const result = await sql`WITH approved AS (
    UPDATE affiliates SET status = 'approved', approved_at = now(), custom_rate = 15, source_program = ${STANDARD_SOURCE}
    WHERE id = ${id} AND status = 'pending' AND program_version = ${CONTRACT_PROGRAM}
      AND NOT EXISTS (SELECT 1 FROM affiliate_agreements WHERE affiliate_id = ${id})
    RETURNING id
  ), offer AS (
    INSERT INTO affiliate_agreements (id, affiliate_id, version, document, document_hash, details, state)
    SELECT ${randomUUID()}, id, ${STANDARD_VERSION}, ${STANDARD_TERMS}, ${digest(STANDARD_TERMS)},
      ${JSON.stringify({ products: 'ALL', acceptanceMode: 'published_offer', noticeEmail: 'info@motionbrand.com' })}::jsonb, 'offered'
    FROM approved RETURNING affiliate_id
  ) INSERT INTO affiliate_agreement_events (affiliate_id, kind, actor, detail)
    SELECT affiliate_id, 'standard_program_approved', ${actor}, ${JSON.stringify({ version: STANDARD_VERSION, requiresNewSignature: true, rate: 15 })}::jsonb
    FROM offer RETURNING id`
  if (!result.length) throw new Error('Only a pending application without an existing agreement can switch to standard signup.')
}

// A published offer is not a fabricated representative signature. The affiliate must sign it.
export async function ensureStandardOffer(id: string) {
  if (!sql) throw new Error('Database unavailable.')
  await ensureAffiliateSchema()
  const partner = await getAffiliateById(id)
  if (partner?.program_version !== CONTRACT_PROGRAM || partner.source_program !== STANDARD_SOURCE || partner.status !== 'approved') throw new Error('An approved standard-program account is required.')
  await sql`INSERT INTO affiliate_agreements (id, affiliate_id, version, document, document_hash, details, state)
    VALUES (${randomUUID()}, ${id}, ${STANDARD_VERSION}, ${STANDARD_TERMS}, ${digest(STANDARD_TERMS)},
      ${JSON.stringify({ products: 'ALL', acceptanceMode: 'published_offer', noticeEmail: 'info@motionbrand.com' })}::jsonb, 'offered')
    ON CONFLICT (affiliate_id) DO NOTHING`
  const agreement = (await sql`SELECT * FROM affiliate_agreements WHERE affiliate_id = ${id}`)[0]
  if (agreement?.version !== STANDARD_VERSION || agreement.document_hash !== digest(STANDARD_TERMS) || agreement.document !== STANDARD_TERMS) throw new Error('This account has a different agreement. Contact MOTION before changing it.')
  return agreement
}

// Called only after a successful email-code login or by the authenticated signature endpoint.
// Old application-only consent is deliberately never treated as standard agreement acceptance.
export async function activateStandardAfterLogin(id: string) {
  const partner = await getAffiliateById(id)
  if (partner?.source_program !== STANDARD_SOURCE || partner.status !== 'approved' || partner.program_version !== CONTRACT_PROGRAM) return
  const agreement = await ensureStandardOffer(id)
  if (agreement.activated_at) return
  const consent = partner.application_consent as Record<string, unknown> | null
  if (consent?.version !== STANDARD_VERSION || consent.hash !== agreement.document_hash || consent.terms !== agreement.document) return
  await signStandardAgreement(id, { ...consent, applicationVersion: consent.version, hash: consent.hash }, { userAgent: 'Email-code verification of signed signup', signupSignedAt: String(consent.signedAt) })
}

export async function signStandardAgreement(id: string, input: Record<string, unknown>, evidence: { userAgent: string; signupSignedAt?: string }) {
  if (!sql) throw new Error('Database unavailable.')
  const agreement = await ensureStandardOffer(id)
  if (agreement.state !== 'offered' || input.hash !== agreement.document_hash) throw new Error('Reload and review your current agreement before signing.')
  const partner = await getAffiliateById(id)
  const consent = standardConsent({ ...input, applicationVersion: STANDARD_VERSION }, `${partner!.first_name} ${partner!.last_name}`)
  const now = new Date().toISOString()
  const stamp = JSON.stringify({ ...consent, terms: undefined, name: consent.signature, email: partner!.email, at: now,
    emailVerifiedAt: now, ...evidence })
  const changed = await sql`WITH active AS (
    UPDATE affiliate_agreements SET athlete_signature = ${stamp}::jsonb, state = 'active', activated_at = ${now},
      initial_term_end_at = NULL, partnership_end_at = NULL
    WHERE affiliate_id = ${id} AND version = ${STANDARD_VERSION} AND state = 'offered' AND document_hash = ${String(input.hash)}
      AND company_signature IS NULL
      AND EXISTS (SELECT 1 FROM affiliates WHERE id = ${id} AND status = 'approved' AND source_program = ${STANDARD_SOURCE} AND program_version = ${CONTRACT_PROGRAM})
    RETURNING id, affiliate_id
  ), period AS (
    INSERT INTO affiliate_commission_periods (agreement_id, starts_at, ends_at, source)
    SELECT id, ${now}::timestamptz, NULL, 'partnership' FROM active RETURNING id
  ) INSERT INTO affiliate_agreement_events (affiliate_id, kind, actor, detail)
    SELECT affiliate_id, 'standard_signed_and_activated', ${String(partner!.email)}, ${stamp}::jsonb FROM active RETURNING id`
  if (!changed.length) throw new Error('This agreement changed. Reload your account before continuing.')
}

export function validStandardAcceptance(agreement: Record<string, unknown>) {
  const signature = agreement.athlete_signature as Record<string, unknown> | null
  const details = agreement.details as Record<string, unknown> | null
  return agreement.version === STANDARD_VERSION && agreement.document_hash === digest(STANDARD_TERMS) &&
    agreement.document === STANDARD_TERMS && details?.acceptanceMode === 'published_offer' &&
    signature?.version === STANDARD_VERSION && signature.hash === agreement.document_hash &&
    !!signature.emailVerifiedAt && signature.agree === true && signature.adult === true && signature.electronicConsent === true && signature.extensionConsent === true
}

import { CONTRACT_VERSION, APPLICATION_VERSION, EXTENSION_TERMS, APPLICATION_TERMS, DETAIL_FIELDS, type ContractDetails } from './athlete-terms'
export * from './athlete-terms'
import { createHash } from 'node:crypto'
import { ATHLETE_AGREEMENT_SOURCE } from './athlete-agreement-source'

export const digest = (text: string) => createHash('sha256').update(text).digest('hex')
export const cleanName = (v: string) => v.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en-US')

export function applicationConsent(input: Record<string, unknown>, name: string) {
  if (input.applicationVersion !== APPLICATION_VERSION) throw new Error('Reload the application to review the current terms.')
  if (input.adult !== true || input.agree !== true || input.electronicConsent !== true || input.extensionConsent !== true)
    throw new Error('Confirm your eligibility, application terms, electronic signature consent, and commission-only terms.')
  const signature = typeof input.signature === 'string' ? input.signature.trim() : ''
  if (signature.length > 120 || cleanName(signature) !== cleanName(name)) throw new Error('Type your full legal name exactly as entered above to sign your application.')
  return { version: APPLICATION_VERSION, signature, signedAt: new Date().toISOString(), terms: APPLICATION_TERMS, extensionTerms: EXTENSION_TERMS, hash: digest(APPLICATION_TERMS + '\n' + EXTENSION_TERMS), adult: true, electronicConsent: true, extensionConsent: true }
}

export function validateDetails(input: Record<string, unknown>): ContractDetails {
  const details = {} as ContractDetails
  for (const [key, label] of DETAIL_FIELDS) {
    const v = typeof input[key] === 'string' ? input[key].trim() : ''
    if (!v || v.length > 3000 || /\[[^\]]*\]|\b(TBD|TODO)\b/i.test(v)) throw new Error(`Complete ${label}.`)
    details[key] = v
  }
  for (const key of ['companyAddress', 'representative', 'title', 'athleteAddress', 'county'] as const) {
    if (/^(none|n\/?a|unknown|pending)$/i.test(details[key]) || details[key].length < 2) throw new Error(`Complete ${key} with the actual agreed information.`)
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(details.noticeEmail)) throw new Error('Enter a valid MOTION notice email.')
  if (!/^(ALL|\d+(\s*,\s*\d+)*)$/.test(details.products)) throw new Error('Use ALL or comma-separated Shopify product IDs.')
  if (!/^\d+(\.\d{1,2})?$/.test(details.benefitValue)) throw new Error('Enter a valid benefits value.')
  if (!/^\d{1,3}$/.test(details.videos)) throw new Error('Enter a whole number of videos.')
  if (!/^\d{1,2}$/.test(details.deadline) || +details.deadline < 1 || +details.deadline > 30) throw new Error('The delivery day must be from 1 to 30.')
  return details
}

export function renderContract(a: Record<string, unknown>, d: ContractDetails): string {
  const name = `${a.first_name} ${a.last_name}`
  const fields = `Partnership details\nMOTION legal name: I GOT MOTION LLC, doing business as MOTION\nCompany address: ${d.companyAddress}\nMOTION representative: ${d.representative}, ${d.title}; ${d.noticeEmail}\nAthlete: ${name}\nAthlete notice address: ${d.athleteAddress}; ${a.email}\nSocial accounts: Instagram ${a.instagram || 'None'}; TikTok ${a.tiktok || 'None'}\nInitial term: Day 1 through Day 30. Day 1 is the UTC date MOTION activates the partnership after both signatures, verified tracking, and receipt of the agreed product allocation. The portal activation record supplies the calendar dates. Both parties agree to this date-setting method.\nReferral code: ${a.code} (tracking only; no customer discount)\nTracked link: https://www.motionpouches.com/r/${a.code}\nCommission: 15% of Net Sales. No minimum payout. No recruiting overrides or automatic tier increases.\nFixed pay: None.\nCommissionable products: ${d.products === 'ALL' ? 'All retail merchandise and pouch products' : `Shopify product IDs ${d.products}`}; https://www.motionpouches.com. Gift cards, shipping protection, wholesale/resale, and automatic subscription renewals are excluded.\nInitial products: ${d.allocation}\nInitial merchandise: ${d.merchandise}\nFair market value: USD ${d.benefitValue}\nRestrictions: ${d.restrictions}\nGoverning law and courts: Tennessee; ${d.county} County, Tennessee, and the federal courts serving that county, subject to mandatory law.\n`
  const schedule = `Athlete: ${name}\nRequired original videos: ${d.videos}\nLength: ${d.length}\nDeadline: Day ${d.deadline}\nDelivery location: ${d.delivery}\nCampaign: ${d.campaign}\nBrief and approved claims: ${d.brief}\nAdditional required assets: ${d.additional}\nSpecification variations: ${d.variations}\n\n`
  let text = ATHLETE_AGREEMENT_SOURCE.replace(/Partnership details\n[\s\S]*?(?=Day 1 is the agreed start date)/, fields + '\n')
    .replace(/For MOTION\nSignature:[\s\S]*?Printed legal name: \[Full legal name\]/, `For MOTION: ${d.representative}, ${d.title}.\nAthlete: ${name}.\nElectronic signatures, authenticated identities, document hash, and UTC timestamps are attached to this agreement's permanent signature record.`)
    .replace(/Athlete: \[Full legal name\][\s\S]*?(?=Content guidance)/, schedule)
    .replace(/Complete all bracketed fields and Schedule A before signing\. Write None for items that do not apply\. /, '')
  text += `\n\nADDENDUM: APPROVAL AND COMMISSION-ONLY EXTENSIONS\nVersion ${CONTRACT_VERSION}\n\nMOTION may approve or decline applications. Only a completed agreement signed by both parties and an activation record authorize participation.\n\n${EXTENSION_TERMS}\n\nThe completed Partnership details and Schedule A above replace the template blanks. The Day 1 activation method above controls conflicting date-entry instructions. This addendum forms part of the agreement and controls only its stated conflicts. All other terms remain in effect.\n`
  if (/\[[^\]]*\]/.test(text)) throw new Error('The agreement still contains uncompleted fields.')
  return text
}

export function inCommissionWindow(orderAt: string, periods: { starts_at: string; ends_at: string | null }[]): boolean {
  const t = new Date(orderAt).getTime()
  return Number.isFinite(t) && periods.some(p => t >= new Date(p.starts_at).getTime() && (p.ends_at === null || t < new Date(p.ends_at).getTime()))
}

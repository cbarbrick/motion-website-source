export const CONTRACT_VERSION = 'motion-athlete-2026-11-19-v1'
export const APPLICATION_VERSION = 'motion-application-2026-11-19-v1'
export const CONTRACT_PROGRAM = 'athlete_15_v1'
export const EXTENSION_TERMS = `Commission-only continuation and extensions. After the initial 30-day term, MOTION may continue this partnership on a commission-only basis, or extend a stated commission-only end date, for any duration and any number of times, including indefinitely. MOTION will record each continuation or extension in the partner portal and give written notice to Athlete's notice email. No review date, length of participation, sales result, or extension creates a right to a salary, retainer, guaranteed fee, higher commission, or paid partnership. Fixed pay or changed commission requires a separate agreement signed by both parties. Athlete may end participation under Section 7. An extension does not require additional deliverables or product benefits, renew the 90-day content license, or reduce valid earned commissions. Section 3's continuing commission protection remains in effect. This clause replaces only the conflicting no-automatic-renewal and both-signatures-for-renewal requirements on page 2 and permits these extensions under Section 8. All other changes still require the agreement specified in Section 8. This addendum applies only when both parties sign this version; it does not amend an earlier signed agreement.`
export const APPLICATION_TERMS = `MOTION reviews every application and may approve or decline it. Applying does not activate a partnership or create a right to earnings, products, fixed pay, or acceptance. New partnerships offer 15% of eligible Net Sales, no minimum payout, and no recruiting bonuses or automatic tier increases. If selected, the applicant must review and sign the completed Athlete Partnership Agreement, Schedule A, and commission-only extension addendum; MOTION must also sign. Participation is for adults at least 18 and legally able to contract. Honest endorsements, clear advertising disclosures, and approved product claims are required. The completed signed agreement controls. Information is used to review and administer the application under MOTION's privacy policy; applying is not marketing consent.`


export const DETAIL_FIELDS = [
  ['companyAddress', 'MOTION legal address'], ['representative', 'MOTION signer full name'], ['title', 'MOTION signer title'],
  ['noticeEmail', 'MOTION notice email'], ['athleteAddress', 'Athlete notice address'], ['county', 'Tennessee county for venue'],
  ['products', 'Eligible product IDs (comma separated Shopify numeric IDs, or ALL)'],
  ['allocation', 'Initial products and quantities (or None)'], ['merchandise', 'Initial merchandise, quantities and sizes (or None)'],
  ['benefitValue', 'Fair market value of initial benefits in USD'], ['restrictions', 'School, league or sponsor restrictions (or None)'],
  ['videos', 'Number of original videos'], ['length', 'Length of each video (or None if no videos)'],
  ['deadline', 'Delivery deadline, expressed as a day number from 1 to 30'], ['delivery', 'Delivery email or upload URL'],
  ['campaign', 'Products and intended campaign'], ['brief', 'Creative brief and approved claims'],
  ['additional', 'Additional assets and deadlines (or None)'], ['variations', 'Specification variations (or None)'],
] as const
export type ContractDetails = Record<(typeof DETAIL_FIELDS)[number][0], string>

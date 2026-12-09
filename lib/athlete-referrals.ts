// Approved athlete attribution. These identifiers track referrals, never discounts.
// Public team links are defined separately in athlete-landings.ts. New public
// landing pages do not receive commission codes without approved terms.
const ATHLETE_REFERRALS = [{ path: '/brendan-allen', code: 'ALLIN' }] as const

export function athleteReferralForPath(path: string): string | undefined {
  return ATHLETE_REFERRALS.find(athlete => athlete.path === path.replace(/\/$/, ''))?.code
}

export function athleteLandingForCode(code: string): string | undefined {
  return ATHLETE_REFERRALS.find(athlete => athlete.code === code.toUpperCase())?.path
}

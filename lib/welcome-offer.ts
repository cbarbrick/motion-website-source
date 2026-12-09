export const WELCOME_OFFER_SEEN = 'motion_first_box_offer_v1'
export const WELCOME_OFFER_OPEN = 'motion:first-box-offer-open'

export const SHOP_GOALS = [
  {
    id: 'focus', label: 'Focus', title: 'For your focus.',
    description: '100 mg Alpha-GPC and 100 mg citicoline per pouch. Get to know the MOTION formula, then choose your flavor below.',
  },
  {
    id: 'energy', label: 'Energy', title: 'Energy, your way.',
    description: '40 mg of natural caffeine and 100 mg L-theanine per pouch. Choose your flavor and build your first box below.',
  },
  {
    id: 'both', label: 'Both', title: 'Focus. Energy. MOTION.',
    description: 'Eight active ingredients, including Alpha-GPC, citicoline, and 40 mg of natural caffeine per pouch. Find your flavor below.',
  },
] as const

export type ShopGoal = typeof SHOP_GOALS[number]

export function getShopGoal(value: unknown): ShopGoal | undefined {
  return SHOP_GOALS.find(goal => goal.id === value)
}

export function shopGoalHref(goal: ShopGoal['id']) {
  return `/shop?goal=${goal}#your-motion`
}

// Welcome people while browsing; never interrupt checkout, account tools,
// customer support, legal pages, or partner/admin areas.
export function canAutoShowWelcomeOffer(path: string) {
  return ['/', '/science', '/athletes', '/capsules', '/swag', '/win'].includes(path)
}

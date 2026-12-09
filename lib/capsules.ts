import type { ProductVariant, SellingPlan } from './types'

export const CAPSULE_FIRST_ORDER_CODE = 'LOCKIN40'
export const CAPSULE_FIRST_ORDER_DISCOUNT = 0.4

/** Use the variant's Shopify allocation, never a guessed subscription price. */
export function capsulePricing(variant: ProductVariant, plan?: SellingPlan | null) {
  const regular = Number(variant.price.amount)
  const allocation = variant.sellingPlanAllocations?.nodes.find(item => item.sellingPlan.id === plan?.id)
  const prices = allocation?.priceAdjustments ?? []
  const subscription = prices.length ? Number(prices[0].price.amount) : null
  const renewal = prices.length ? Number(prices[prices.length - 1].price.amount) : null
  const first = subscription === null ? null : Math.round(subscription * 100 * (1 - CAPSULE_FIRST_ORDER_DISCOUNT)) / 100
  return { regular, subscription, renewal, first, currency: variant.price.currencyCode }
}

export const CAPSULE_BLENDS = [
  { name: 'Ignition', number: '01', note: 'Two amino acids. One 700 mg blend.', ingredients: [
    { name: 'L-Theanine', amount: 'Part of the 700 mg blend', image: '/ingredients/l-theanine.png' },
    { name: 'L-Tyrosine', amount: 'Part of the 700 mg blend', image: '/ingredients-capsules/l-tyrosine.png' },
  ] },
  { name: 'Neuro-Boost', number: '02', note: 'Four ingredients, individually listed.', ingredients: [
    { name: 'Alpha-GPC', amount: '300 mg', image: '/ingredients/alpha-gpc.png' },
    { name: 'Citicoline', amount: '250 mg · CDP-Choline', image: '/ingredients/citicoline.png' },
    { name: 'Huperzia serrata', amount: '5 mg · 1% Huperzine A', image: '/ingredients-capsules/huperzine-a.png' },
    { name: 'Black pepper extract', amount: '5 mg · 95% Piperine', image: '/ingredients-capsules/piperine.png' },
  ] },
  { name: 'Mood & Motivation', number: '03', note: 'Amino acids and botanical extracts.', ingredients: [
    { name: 'SAM-e', amount: '100 mg', image: '/ingredients-capsules/sam-e.png' },
    { name: 'DL-Phenylalanine', amount: '500 mg', image: '/ingredients-capsules/dlpa.png' },
    { name: 'Rhodiola rosea', amount: '300 mg · 3% Rosavins', image: '/ingredients/rhodiola.png' },
    { name: 'Bacopa monnieri', amount: '300 mg · 50% Bacosides', image: '/ingredients-capsules/bacopa.png' },
  ] },
  { name: 'Cellular Energy', number: '04', note: 'PQQ alongside three B vitamins.', ingredients: [
    { name: 'PQQ', amount: '20 mg', image: '/ingredients-capsules/pqq.png' },
    { name: 'Vitamin B6', amount: '20 mg · P-5-P', image: '/ingredients-capsules/vitamin-b6.png' },
    { name: 'Folate', amount: '400 mcg · L-5-MTHF', image: '/ingredients-capsules/folate.png' },
    { name: 'Vitamin B12', amount: '500 mcg · Methylcobalamin', image: '/ingredients/b12.png' },
  ] },
]

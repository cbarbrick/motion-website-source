// Exact usage wording supplied by the owner, December 1, 2026.
// Keep the visible directions and search-facing FAQs aligned.
export const PRODUCT_USAGE_STEPS = [
  'Tuck one pouch between your lip and gum.',
  'As the ingredients mix with your saliva, swallow the liquid normally.',
  'Remove and discard the used pouch. Do not swallow the pouch itself. Follow the directions and warnings on your can.',
] as const

export const PRODUCT_USAGE = PRODUCT_USAGE_STEPS.join(' ')

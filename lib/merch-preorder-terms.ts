import type { CartLine } from './types'

export const PREORDER_SHIPPING = 'Estimated to ship about one month after your order.'
export const PREORDER_PAYMENT = 'Full payment is collected at checkout.'
export const PREORDER_SIZES = ['S', 'M', 'L', 'XL', '2XL'] as const

/** Visible line properties travel with the item into Shopify checkout and the order. */
export function merchCartLine(merchandiseId: string, preorder: boolean): CartLine {
  return {
    merchandiseId,
    quantity: 1,
    ...(preorder ? { attributes: [
      { key: 'Order type', value: 'Preorder' },
      { key: 'Estimated shipping', value: 'About one month after your order' },
      { key: 'Payment', value: 'Paid in full at checkout' },
    ] } : {}),
  }
}

import type { MoneyV2 } from '@/lib/types'
import { merchRegularCents } from '@/lib/merch-comparison'
import styles from './MerchComparePrice.module.css'

export default function MerchComparePrice({ price, maxPrice, isGiftCard = false }: {
  price: MoneyV2
  maxPrice?: MoneyV2
  isGiftCard?: boolean
}) {
  const regular = merchRegularCents(price, isGiftCard)
  if (regular === null) return null
  const comparison = regular / 100
  const comparisonLabel = new Intl.NumberFormat('en-US', {
    style: 'currency', currency: 'USD', minimumFractionDigits: Number.isInteger(comparison) ? 0 : 2,
  }).format(comparison)
  const from = maxPrice && Number(maxPrice.amount) !== Number(price.amount)

  return <>
    <del className={styles.compare}><span className={styles.label}>Original price </span>{from ? 'From ' : ''}{comparisonLabel}</del>
    <span className={styles.label}>Sale price </span>
  </>
}

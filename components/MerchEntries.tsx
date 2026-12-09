'use client'

import { createContext, useContext, type ReactNode } from 'react'
import type { MoneyV2 } from '@/lib/types'
import { merchEntryEstimate } from '@/lib/merch-entries'
import { useCampaign } from './CampaignClock'
import ProductGiveawayNote from './ProductGiveawayNote'
import styles from './MerchEntries.module.css'

const CampaignLive = createContext(false)

// One clock for the whole catalog. Cards only update when campaign availability changes.
export function MerchEntryProvider({ children }: { children: ReactNode }) {
  const { live } = useCampaign(0)
  return <CampaignLive value={live}>{children}</CampaignLive>
}

export function MerchEntryBadge({ price, maxPrice, isGiftCard = false }: {
  price: MoneyV2; maxPrice?: MoneyV2; isGiftCard?: boolean
}) {
  const live = useContext(CampaignLive)
  const estimate = live && !isGiftCard ? merchEntryEstimate(price, maxPrice) : null
  if (!estimate) return null
  return <span className={styles.badge}>
    <strong>{estimate.from && <small>From </small>}{estimate.totalEntries.toLocaleString('en-US')}</strong>
    <span>est. entries</span>
    <small>for subscribers</small>
  </span>
}

export function MerchEntryEstimate({ price, maxPrice, isGiftCard = false }: {
  price: MoneyV2; maxPrice?: MoneyV2; isGiftCard?: boolean
}) {
  const live = useContext(CampaignLive)
  const estimate = live && !isGiftCard ? merchEntryEstimate(price, maxPrice) : null
  if (!estimate) return null
  const count = estimate.totalEntries.toLocaleString('en-US')
  return <div className={styles.estimate}>
    <div aria-live="polite" aria-atomic="true">
      <p className={styles.title}><strong>{estimate.from ? 'From ' : ''}{count}</strong> estimated Urus entries</p>
      <p className={styles.qualification}>For eligible subscribers</p>
      <p className={styles.math}>${estimate.amount.toFixed(2)} eligible spend: {estimate.eligibleDollars} whole dollars × {estimate.entriesPerDollar} entries per $1 = {count} estimated entries.</p>
    </div>
    <ProductGiveawayNote product="Merch" compact />
  </div>
}

'use client'

import { useState, type CSSProperties } from 'react'
import Image from 'next/image'
import type { ProductVariant, SellingPlan } from '@/lib/types'
import { SHOP_FLAVORS, shopFlavor } from '@/lib/shop-flavors'
import BuildABox from './BuildABox'
import type { ReferralOffer } from './FirstBoxOffer'
import ProductBackdrop from './ProductBackdrop'
import { ReviewSummary } from './ad-team/ProductProof'
import shopStyles from './Shop.module.css'
import styles from './BrendanLanding.module.css'

export default function AthleteShop({ variants, sellingPlan, initialNow, athleteName, portrait, portraitAlt, portraitCaption, referralOffer }: {
  athleteName: string
  portrait: string
  portraitAlt: string
  portraitCaption?: string
  referralOffer?: ReferralOffer
  variants: ProductVariant[]
  sellingPlan: SellingPlan | null
  initialNow: number
}) {
  const galleryItems = [
    { key: 'portrait', src: portrait, alt: portraitAlt },
    ...SHOP_FLAVORS.map(flavor => ({ key: flavor.theme, src: `/campaign/shop-cans/${flavor.theme}-transparent-2026-11-06.png`, alt: `MOTION ${flavor.label} nicotine-free pouch can` })),
  ]
  const [flavor, setFlavor] = useState('Mint')
  const [gallery, setGallery] = useState(0)
  const selected = shopFlavor(flavor)
  const visual = galleryItems[gallery]

  return (
    <div className={styles.shopGrid}>
      <div className={styles.productGallery}>
        <div className={styles.productStage} data-portrait={gallery === 0} style={{ '--flavor': selected.color } as CSSProperties}>
          {gallery !== 0 && <ProductBackdrop />}
          <Image src={visual.src} alt={visual.alt} width={gallery === 0 ? 1122 : 1363} height={gallery === 0 ? 1402 : 1154} quality={90} sizes="(max-width: 760px) 100vw, 650px" className={styles.productImage} />
          {gallery === 0 && portraitCaption && <div className={styles.portraitCaption}><span>TEAM MOTION</span><strong>{portraitCaption}</strong></div>}
        </div>
        <div className={styles.galleryThumbs} role="group" aria-label="Product images">
          {galleryItems.map((item, index) => <button type="button" key={item.key} aria-label={`Show ${index === 0 ? athleteName : item.alt}`} aria-pressed={gallery === index} onClick={() => setGallery(index)}><Image src={item.src} alt="" width={160} height={140} sizes="150px" /></button>)}
        </div>
        <p className={styles.galleryNote}>{athleteName.toUpperCase()} × MOTION</p>
      </div>
      <div className={`${shopStyles.page} ${styles.purchasePanel}`} style={{ '--shop-accent': selected.color } as CSSProperties}>
        <h2 className={styles.purchaseTitle}>MOTION POUCHES</h2><ReviewSummary />
        <BuildABox variants={variants} sellingPlan={sellingPlan} initialNow={initialNow} initialFlavor="Mint" presentation="shop" entryExplanationInDetails onFlavorChange={next => { setFlavor(next); setGallery(galleryItems.findIndex(item => item.key === shopFlavor(next).theme)) }} referralOffer={referralOffer} />
      </div>
    </div>
  )
}

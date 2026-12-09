import Image from 'next/image'
import styles from './MerchSaleHero.module.css'

export default function MerchSaleHero() {
  return <section className={styles.hero} aria-labelledby="merch-sale-heading">
    <div className={styles.inner}>
      <div className={styles.copy}>
        <div className={styles.stampFrame}>
          <h1 id="merch-sale-heading" className={styles.stamp}>
            <span className={styles.kicker}>CHRISTMAS</span>
            <strong className={styles.sale}>SALE</strong>
          </h1>
          <Image className={`${styles.mistletoe} ${styles.mistletoeTop}`} src="/merch-images/christmas-2026/mistletoe.png" alt="" aria-hidden="true" width={1536} height={1024} sizes="(max-width: 760px) 64px, 140px" />
          <Image className={`${styles.mistletoe} ${styles.mistletoeBottom}`} src="/merch-images/christmas-2026/mistletoe.png" alt="" aria-hidden="true" width={1536} height={1024} sizes="(max-width: 760px) 64px, 140px" />
        </div>
        <p className={styles.offer}>
          <span className={styles.offerDiscount}>50% OFF</span>{' '}
          <span className={styles.offerMerch}>MERCH</span>
        </p>
      </div>
      <figure className={styles.photo}>
        <Image src="/merch-images/christmas-2026/steve-santa.png" alt="AI-created image of SteveWillDoIt wearing a Santa hat and MOTION washed charcoal T-shirt, holding a MOTION Heritage Duffel beside the Christmas sale sign" fill sizes="(max-width: 760px) 320px, 420px" preload />
      </figure>
    </div>
  </section>
}

import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import Header from '@/components/Header'
import MotionLogo from '@/components/MotionLogo'
import MerchBuyBox from '@/components/MerchBuyBox'
import MafiaJewelry from '@/components/MafiaJewelry'
import MafiaProductGallery from '@/components/MafiaProductGallery'
import MafiaPrizeGallery from '@/components/MafiaPrizeGallery'
import MafiaDropVideo from '@/components/MafiaDropVideo'
import { getProduct } from '@/lib/shopify'
import { pageMetadata } from '@/lib/site'
import styles from './page.module.css'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = pageMetadata('/motion-mafia', {
  title: 'MOTION MAFIA | Limited Edition.',
  description: 'Meet the limited-edition MOTION MAFIA box. One lucky order will receive a bust-down diamond MOTION chain.',
  robots: { index: false, follow: false },
  openGraph: { images: [{ url: '/mafia/box-contents.jpg', width: 1080, height: 1000, alt: 'The limited-edition MOTION MAFIA box and collection' }] },
  twitter: { images: ['/mafia/box-contents.jpg'] },
})

export default async function MotionMafiaPage() {
  // This drop needs its own confirmed product and inventory. Never substitute the
  // ordinary pouch bundle or enable orders with an invented price.
  const handle = process.env.MOTION_MAFIA_PRODUCT_HANDLE?.trim()
  const enabled = process.env.MOTION_MAFIA_CHECKOUT_ENABLED === 'true'
  const product = enabled && handle ? await getProduct(handle) : null
  const connected = product?.handle === handle && Boolean(product?.variants.nodes.length)
  const available = connected && product?.variants.nodes.some(variant => variant.availableForSale)
  const heroAction = enabled && connected && !available ? 'SOLD OUT' : 'LIMITED STOCK'
  const description = <div className={styles.boxDescription}>
    <p>One sleeve each of Blue Raspberry, Mint and Mango, a MOTION MAFIA T-shirt or hat, a MOTION chain, and the sticker pack.</p>
    <p className={styles.shirtNotice}>Choose a T-shirt or hat for your box. If you choose a T-shirt, select your size below.</p>
  </div>

  return <div className={styles.page}>
    <div className={styles.navigation}><Header /></div>

    <section className={styles.hero} id="drop" aria-labelledby="mafia-heading">
      <div className={styles.heroTexture} aria-hidden="true" />
      <h1 className={styles.heroWelcome} id="mafia-heading">WELCOME TO THE<span className={styles.srOnly}> MOTION MAFIA</span></h1>
      <div className={`${styles.sticker} ${styles.stickerSkull} ${styles.heroSkull}`} aria-hidden="true" />
      <div className={`${styles.sticker} ${styles.stickerSpade} ${styles.heroSpade}`} aria-hidden="true" />
      <MafiaJewelry />
      <div className={styles.heroCopy}><div className={styles.heroActions}><a className={styles.primary} href="#get-the-box">{heroAction}</a></div></div>
    </section>

    <div className={styles.pageContent}>
      <div className={styles.pageArtwork} aria-hidden="true">
        {Array.from({ length: 7 }, (_, index) => <div className={styles.artworkBand} key={index}>
          <div className={`${styles.sticker} ${styles.stickerSkull} ${styles.backgroundSkull}`} />
          <div className={`${styles.sticker} ${styles.stickerSpade} ${styles.backgroundSpade}`} />
          <div className={`${styles.sticker} ${styles.stickerWordmark} ${styles.backgroundWordmark}`} />
        </div>)}
      </div>

    <section className={styles.contents} id="get-the-box" aria-labelledby="order-heading">
      <MafiaProductGallery />
      <div className={styles.orderPanel}>
        <h2 id="order-heading">THE MAFIA <span>BOX.</span></h2>
        {!enabled &&
          <div className={styles.previewPrice}>
            <span className={styles.srOnly}>Original price</span><del>$500</del>
            <span className={styles.srOnly}>Sale price</span><strong>$250</strong>
          </div>
        }
        {product && connected ? <MerchBuyBox product={product} presentation="mafia">{description}</MerchBuyBox> : <>
          {description}
          <button className={styles.primary} type="button" disabled aria-describedby="mafia-order-status">{enabled ? 'CURRENTLY UNAVAILABLE' : 'LIMITED STOCK'}</button>
          <p id="mafia-order-status" className={styles.orderStatus}>{enabled ? 'Please check back soon.' : 'Preview only. Checkout is disabled.'}</p>
        </>}
      </div>
    </section>

    <section className={styles.prize} id="diamond-necklace" aria-labelledby="diamond-heading">
      <h2 className={styles.prizeHeadline} id="diamond-heading">
        <span className={styles.prizeIntro}>ONE LUCKY ORDER WILL RECEIVE A</span>{' '}
        <span className={styles.prizeStatement}><span className={styles.keepTogether}>BUST-DOWN</span> DIAMOND</span>{' '}
        <span className={styles.prizeFinal}>MOTION CHAIN.</span>
      </h2>
      <MafiaPrizeGallery />
    </section>

    <section className={styles.filmSection} id="watch-the-drop" aria-label="MOTION MAFIA box video">
      <div className={styles.filmColumn}>
        <MafiaDropVideo />
      </div>
    </section>

    <section className={styles.elites} id="join-the-elites" aria-labelledby="elites-heading">
      <h2 id="elites-heading">JOIN THE <span>ELITES.</span></h2>
      <div className={styles.elitePortraits}>
        <figure className={styles.elitePortrait}>
          <Image src="/mafia/elites/steve-motion-chain-preview.webp" alt="Preview composite of SteveWillDoIt with a diamond MOTION chain digitally added" width={1024} height={1536} sizes="(max-width: 760px) 90vw, (max-width: 1280px) 45vw, 540px" />
          <figcaption>STEVE<span>WILLDOIT</span></figcaption>
        </figure>
        <figure className={styles.elitePortrait}>
          <Image src="/mafia/elites/tommy-motion-chain-preview.webp" alt="Preview composite of Tommy McMillen with a diamond MOTION chain digitally added" width={1024} height={1536} sizes="(max-width: 760px) 90vw, (max-width: 1280px) 45vw, 540px" />
          <figcaption>TOMMY<span>MCMILLEN</span></figcaption>
        </figure>
      </div>
    </section>

    <section className={styles.faq} aria-labelledby="faq-heading"><h2 id="faq-heading">THE DETAILS.</h2>
      <details><summary>What’s included in the box?<span aria-hidden="true">+</span></summary><p>One sleeve each of Blue Raspberry, Mint and Mango, your choice of a MOTION MAFIA T-shirt or hat, a MOTION chain, and a MOTION MAFIA sticker pack. Choose TSHIRT or HAT before adding your box to the cart. T-shirt orders also require a size.</p></details>
      <details><summary>Does every box include the diamond chain?<span aria-hidden="true">+</span></summary><p>Every box includes a MOTION chain. One lucky order will receive the special bust-down diamond MOTION chain.</p></details>
      <details><summary>How many boxes are in this drop?<span aria-hidden="true">+</span></summary><p>Limited stock. Available while supplies last.</p></details>
    </section>
    <section className={styles.stickerSection} id="mafia-mentality" aria-labelledby="sticker-heading">
      <h2 id="sticker-heading">MAFIA<br /><span>MENTALITY.</span></h2>
      <p>The marks.<br />The mindset.<br />The family.</p>
    </section>
    <footer className={styles.footer}><Link href="/" aria-label="MOTION home"><MotionLogo width={150} /></Link><span>ALWAYS FORWARD.</span><nav aria-label="Footer"><Link href="/support">Contact</Link><Link href="/privacy-policy">Privacy</Link><Link href="/terms-and-conditions">Terms</Link></nav></footer>
    </div>
  </div>
}

import type { CSSProperties } from 'react'
import Image from 'next/image'
import { getProduct, mainSellingPlan } from '@/lib/shopify'
import ProductProof, { ReviewSummary, TeamStrip, NextBatchBar } from '@/components/ad-team/ProductProof'
import AthleteQuickBuy from '@/components/ad-team/BrendanQuickBuy'
import { blackFridayActive } from '@/lib/black-friday-offer'
import { SHOP_FLAVORS } from '@/lib/shop-flavors'
import MotionLogo from '@/components/MotionLogo'
import AthleteShop from '@/components/AthleteShop'
import AthleteHeroFilm from '@/components/AthleteHeroFilm'
import BrendanLandingNav from '@/components/BrendanLandingNav'
import BrendanIngredients from '@/components/BrendanIngredients'
import styles from '@/components/BrendanLanding.module.css'

import { athleteLandingContent, type TeamAthlete } from '@/lib/athlete-landings'

const questions = [
  ['Does MOTION contain nicotine or tobacco?', 'No. MOTION pouches are nicotine-free and tobacco-free.'],
  ['How much caffeine is in a pouch?', 'Each pouch contains 40mg of natural caffeine, combined from guarana seed extract and green coffee bean extract. Follow the directions and warnings on your can.'],
  ['How many pouches are in a can?', 'Every can contains 20 pouches. Choose Blue Raspberry, Mint, Mango, or build a box with a mix of flavors.'],
  ['Can I mix flavors in my box?', 'Yes. Choose your box size, then adjust the flavor quantities in the bundle builder. Your price and total update as you build.'],
  ['How do subscriptions work?', 'Your first-box price and monthly renewal price are shown before you add to cart. Manage your subscription through your account. Prefer a single order? Select One-time purchase in the builder.'],
] as const

export default async function AthleteLanding({ athlete }: { athlete: TeamAthlete }) {
  const { isBrendan, firstName, surname, portrait, portraitAlt, portraitCaption, film, referralOffer } = athleteLandingContent(athlete)
  const identityName = isBrendan ? `${firstName} “All In” ${surname}` : athlete.name
  const pageQuestions: readonly (readonly [string, string])[] = [
    ...questions.slice(0, 4),
    [`What is the ${referralOffer.code} offer?`, isBrendan
      ? 'Orders started on this page support Brendan Allen through ALLIN. Purchases started in the main shop do not. The first-box savings shown are MOTION’s standard first-box offer, with no additional referral discount.'
      : `${referralOffer.code} is ${athlete.name}’s Team MOTION code. The first-box savings shown are MOTION’s standard first-box offer, already included in the displayed price. No extra code entry is needed, and the code adds no further discount.`],
    ...questions.slice(4),
  ]
  const product = await getProduct(process.env.NEXT_PUBLIC_SHOPIFY_PRODUCT_HANDLE ?? 'motion-limitless-pouches')
  const plan = mainSellingPlan(product)
  // Request-time campaign state, using the same clock as the regular shop.
  // eslint-disable-next-line react-hooks/purity
  const initialNow = Date.now()

  return (
    <div className={styles.page}>
      <BrendanLandingNav />
      <TeamStrip />
      <NextBatchBar now={initialNow} />
      <section className={styles.hero} aria-labelledby="athlete-heading">
        <div className={styles.heroCopy}>
          <h1 id="athlete-heading" className={styles.heroIdentity} style={{ '--identity-units': identityName.length * .7 + 6 } as CSSProperties}>
            <span>{identityName.toUpperCase()}</span><span className={styles.collaborationMark} aria-hidden="true">×</span><MotionLogo className={styles.heroMotionLogo} priority />
          </h1>
          <h2 className={styles.heroHeadline}>{isBrendan ? 'ALL IN.' : 'STAY IN MOTION.'}<br /><span>ALWAYS FORWARD.</span></h2>
          <p className={styles.heroDescription}>Nicotine-free performance pouches.<br />40mg natural caffeine. 20 pouches per can.</p>
          <ReviewSummary />
          <div className={styles.heroOffer}>
            <Image src="/campaign/shop-cans/mint-transparent-2026-11-06.png" width={1363} height={1154} alt="MOTION Mint performance pouches" sizes="150px" priority />
            <div><strong>{blackFridayActive(initialNow) ? '50% OFF' : 'YOUR FIRST BOX'}</strong><span>{blackFridayActive(initialNow) ? 'Your first subscription box' : 'Build your MOTION routine'}</span><small>Applied automatically. No code needed.</small></div>
          </div>
          <div className={styles.heroActions}><a className={styles.stackLink} href="#shop-motion">{firstName.toUpperCase()}’S<br />PERFORMANCE STACK</a><AthleteQuickBuy athleteName={athlete.name} referralOffer={referralOffer} variants={product?.variants.nodes} sellingPlan={plan} initialNow={initialNow} /></div>
          <p className={styles.heroTerms}>Delivered monthly. Renewal price shown before checkout. Skip or cancel anytime.</p>
        </div>
        <div className={styles.heroMedia}>
          <div className={styles.heroVideo}><AthleteHeroFilm key={athlete.slug} film={film} /></div>
          <ul className={styles.heroFlavors} aria-label="Three MOTION flavors">
            {SHOP_FLAVORS.map(flavor => <li key={flavor.theme}>
              <a href="#shop-motion" style={{ '--flavor': flavor.color } as CSSProperties}>
                <Image src={`/campaign/shop-cans/${flavor.theme}-transparent-2026-11-06.png`} alt="" width={1363} height={1154} sizes="150px" />
                <strong>{flavor.label === 'Blue Raspberry' ? 'BLUE RAZZ' : flavor.label.toUpperCase()}</strong>
                <span>{flavor.theme === 'blue' ? 'Bright & bold' : flavor.theme === 'mint' ? 'Crisp & cool' : 'Tropical & smooth'}</span>
              </a>
            </li>)}
          </ul>
        </div>
      </section>

      {!isBrendan && <section className={`${styles.container} ${styles.athleteBio}`} aria-labelledby="athlete-bio-heading">
        <div><p className={styles.eyebrow}>{athlete.discipline}</p><h2 id="athlete-bio-heading">{athlete.nickname || athlete.name}</h2></div>
        <div><p>{athlete.bio}</p><a href={`https://www.instagram.com/${athlete.instagram}/`} target="_blank" rel="noopener noreferrer">Follow @{athlete.instagram}</a></div>
      </section>}

      <section className={`${styles.container} ${styles.formula}`} aria-labelledby="formula-heading">
        <div className={styles.formulaCopy}>
          <div className={styles.formulaHeading}>
            <h2 id="formula-heading">MORE IN<br />YOUR CORNER.<br /><span>ZERO NICOTINE.</span><span>ZERO MICROPLASTICS.</span></h2>
          </div>
          <div className={styles.formulaStats}>
            <p><strong>40<span>mg</span></strong><span>Natural caffeine in every pouch</span></p>
            <p><strong>8</strong><span>Active ingredients, including L-Theanine, Alpha-GPC and Active Vitamin B12</span></p>
          </div>
        </div>
      </section>

      <section className={`${styles.container} ${styles.flavorSection}`} id="motion-flavors" aria-labelledby="flavors-heading">
        <h2 id="flavors-heading">THREE FLAVORS.<br />ONE MOTION.</h2>
        <div className={styles.flavorCards}>
          {SHOP_FLAVORS.map(flavor => <div className={styles.flavorArt} key={flavor.theme}>
            <Image src={`/campaign/shop-cans/${flavor.theme}-transparent-2026-11-06.png`} alt={`MOTION ${flavor.label} nicotine-free pouches`} width={1363} height={1154} sizes="(max-width: 760px) 30vw, 400px" />
          </div>)}
        </div>
      </section>

      <section className={`${styles.container} ${styles.shop}`} id="shop-motion" aria-label="Build your MOTION bundle">
        {product?.variants.nodes.length ? <AthleteShop athleteName={athlete.name} portrait={portrait} portraitAlt={portraitAlt} portraitCaption={portraitCaption} referralOffer={referralOffer} variants={product.variants.nodes} sellingPlan={plan} initialNow={initialNow} /> : (
          <div className={styles.unavailable}><h2>Your box is one click away.</h2><p>We couldn’t load the box builder. Visit the shop to see available flavors.</p><a className={styles.primary} href="/shop">OPEN THE SHOP</a></div>
        )}
      </section>
      <ProductProof />
      <BrendanIngredients />
      <section className={`${styles.container} ${styles.faq}`} id="motion-faq" aria-labelledby="faq-heading">
        <h2 id="faq-heading">QUESTIONS?</h2>
        <p>Get to know your next daily staple.</p>
        <div className={styles.faqGrid}>
          {pageQuestions.map(([question, answer]) => <details key={question}><summary>{question}<span aria-hidden="true">+</span></summary><p>{answer}</p></details>)}
        </div>
        <a className={styles.primary} href="#shop-motion">BACK TO THE BUNDLE BUILDER</a>
      </section>
    </div>
  )
}

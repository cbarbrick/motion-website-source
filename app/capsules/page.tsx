import Link from 'next/link'
import Image from 'next/image'
import type { Metadata } from 'next'
import { pageMetadata } from '@/lib/site'
import { getProduct, mainSellingPlan } from '@/lib/shopify'
import CapsulesBuyBox from '@/components/CapsulesBuyBox'
import CapsulesIngredients from '@/components/CapsulesIngredients'
import KlaviyoViewedProduct from '@/components/KlaviyoViewedProduct'
import ShopLiquid from '@/components/ShopLiquid'
import styles from '@/components/Capsules.module.css'
import { RETURN_POLICY_SUMMARY } from '@/lib/return-policy'

export const metadata: Metadata = pageMetadata('/capsules', {
  title: 'MOTION Performance Capsules | Your daily routine',
  description: 'Meet MOTION Performance Capsules. Four blends, 14 active ingredients, and 150 capsules per bottle. Explore the formula and choose your delivery.',
})
const HANDLE = 'motion-limitless-capsules-150ct'
const FACTS = [
  ['Limitless Ignition Blend', '700 mg', '†', 'L-Theanine, L-Tyrosine'],
  ['Alpha-GPC', '300 mg', '†'], ['Citicoline (CDP-Choline)', '250 mg', '†'],
  ['Huperzia serrata extract', '5 mg', '†', '1% Huperzine A'],
  ['Black pepper extract', '5 mg', '†', '95% Piperine'],
  ['SAM-e (S-adenosylmethionine)', '100 mg', '†'], ['DLPA (DL-Phenylalanine)', '500 mg', '†'],
  ['Rhodiola rosea extract', '300 mg', '†', '3% Rosavins'],
  ['Bacopa monnieri extract', '300 mg', '†', '50% Bacosides'],
  ['PQQ (Pyrroloquinoline quinone)', '20 mg', '†'],
  ['Vitamin B6', '20 mg', '1,176%', 'As P-5-P'], ['Folate', '400 mcg', '100%', 'As L-5-MTHF'],
  ['Vitamin B12', '500 mcg', '20,833%', 'As Methylcobalamin'],
]

export default async function CapsulesPage() {
  const product = await getProduct(HANDLE)
  const variants = product?.variants.nodes ?? []
  const sellingPlan = mainSellingPlan(product)
  return (
    <div className={styles.page}>
      <div className={styles.backdrop}><ShopLiquid color="#00befe" /></div>
      {variants[0] && <KlaviyoViewedProduct name="MOTION Performance Capsules" id={product?.id} price={Number(variants[0].price.amount)} url="https://www.motionpouches.com/capsules" image="https://www.motionpouches.com/capsules-bottle.webp" />}
      <section className={styles.hero} aria-labelledby="capsule-title">
        <div className={styles.productGrid}>
          <div className={styles.productHeading}>
            <h1 id="capsule-title">Performance<br /><span>capsules.</span></h1>
            <p className={styles.intro}>Four blends. One daily routine.</p>
          </div>
          <div className={styles.gallery}>
            <div className={styles.productStage}>
              <Image className={styles.bottle} src="/capsules-bottle.webp" alt="MOTION Limitless Performance Capsules bottle, 150 capsules" width={1272} height={1272} sizes="(max-width: 760px) 100vw, 55vw" quality={90} priority />
            </div>
            <button type="button" className={styles.labelLink} popoverTarget="capsule-facts">Read Supplement Facts</button>
          </div>
          <div className={styles.purchase}><CapsulesBuyBox variants={variants} sellingPlan={sellingPlan} /></div>
        </div>
      </section>

      <dl className={styles.productStats}>
        <div><dt>Capsules / bottle</dt><dd>150</dd></div><div><dt>Servings / bottle</dt><dd>30</dd></div><div><dt>Active ingredients</dt><dd>14</dd></div><div><dt>Nicotine</dt><dd>Zero</dd></div>
      </dl>

      <section id="capsule-formula" className={`${styles.section} ${styles.formulaSection}`} aria-labelledby="formula-title">
        <div className={styles.formulaIntro}>
          <h2 id="formula-title">Know your<br /><span>capsules.</span></h2>
          <p>14 active ingredients. Four blends.<br />Explore what goes into each one.</p>
          <button type="button" className={styles.outlineButton} popoverTarget="capsule-facts">View Supplement Facts</button>
          <p className={styles.servingNote}>Amounts per serving of 5 capsules.</p>
        </div>
        <CapsulesIngredients />
      </section>

      <div id="capsule-facts" popover="auto" className={styles.facts} role="dialog" aria-labelledby="facts-title">
          <div className={styles.factsHeader}><span>MOTION / Performance Capsules</span><button type="button" popoverTarget="capsule-facts" popoverTargetAction="hide" aria-label="Close Supplement Facts" autoFocus>×</button></div>
          <h2 id="facts-title">Supplement Facts</h2><p className={styles.serving}>Serving size: 5 capsules (3.2 g)<br />Servings per container: 30</p>
          <table><caption className={styles.srOnly}>Amounts per serving and percent Daily Value</caption><thead><tr><th scope="col">Ingredient</th><th scope="col">Amount</th><th scope="col">% DV</th></tr></thead><tbody>
            {FACTS.map(([name, amount, dv, detail]) => <tr key={name}><th scope="row">{name}{detail && <small>{detail}</small>}</th><td>{amount}</td><td>{dv}</td></tr>)}
          </tbody></table>
          <p className={styles.factsNote}>† Daily Value not established. Other ingredients: vegetable cellulose (capsule shell).</p>
          <p className={styles.factsNote}>Contains phenylalanine. Not recommended for children, pregnant or breastfeeding women. Follow the directions and warnings on your bottle.</p>
      </div>

      <section className={`${styles.section} ${styles.faqSection}`} aria-labelledby="faq-title">
        <div><h2 id="faq-title">The<br /><span>essentials.</span></h2><p>Questions? <Link href="/support">Talk to the team</Link></p></div>
        <div className={styles.questions}>
          <details name="capsule-faq"><summary>How do I take them?<span aria-hidden="true">+</span></summary><p>One serving is 5 capsules, with 30 servings per bottle. Follow the directions and warnings on your bottle.</p></details>
          <details name="capsule-faq"><summary>Are these the same formula as the pouches?<span aria-hidden="true">+</span></summary><p>No. Capsules have their own 14-ingredient formula. Both are nicotine free. <Link href="/science">Explore the pouch formula</Link>.</p></details>
          <details name="capsule-faq"><summary>How does the subscription work?<span aria-hidden="true">+</span></summary><p>Your bottles arrive monthly at the renewal price shown above. Skip or cancel anytime through your <Link href="/account">subscription account</Link>.</p></details>
          <details name="capsule-faq"><summary>What about shipping and returns?<span aria-hidden="true">+</span></summary><p>Shipping and taxes are calculated at checkout. {RETURN_POLICY_SUMMARY} See our <a href="https://shop.motionpouches.com/policies/shipping-policy">shipping</a> and <a href="https://shop.motionpouches.com/policies/refund-policy">return policies</a>.</p></details>
        </div>
      </section>
    </div>
  )
}

import Image from 'next/image'
import Link from 'next/link'
import { athleteLandingPath } from '@/lib/athlete-landings'
import { ATHLETES } from '@/lib/community'
import { PRODUCT_REVIEW_PROOF, NEXT_BATCH, nextBatchLabel } from '@/lib/ad-team-proof'
import VideoStories from './VideoStories'
import styles from './ProductProof.module.css'
import { PRODUCT_USAGE_STEPS } from '@/lib/product-usage'

export function RatingStars({ rating }: { rating: number }) {
  return <span className={styles.stars} role="img" aria-label={`${rating} out of 5 stars`}><span aria-hidden="true">★★★★★</span><span aria-hidden="true" style={{ width: `${rating / 5 * 100}%` }}>★★★★★</span></span>
}
export function ReviewSummary() {
  return <a className={styles.ratingLink} href="#customer-reviews"><RatingStars rating={PRODUCT_REVIEW_PROOF.rating} /><strong>{PRODUCT_REVIEW_PROOF.rating}/5</strong><span>{PRODUCT_REVIEW_PROOF.count} reviews</span></a>
}
const team = ['brendan-allen', 'tommy-mcmillen', 'christine-ferea', 'andy-glaze', 'connor-osullivan'].map(slug => ATHLETES.find(a => a.slug === slug)!)
export function TeamStrip() {
  return <aside className={styles.team} aria-label="Team MOTION athletes"><Link className={styles.teamLabel} href="/athletes">TEAM<br /><strong>MOTION</strong></Link><div className={styles.teamTrack}>{team.map(a => <a href={athleteLandingPath(a.slug)} key={a.slug}><Image src={a.image} alt="" width={48} height={48} sizes="48px" /><span>{a.name}</span></a>)}</div></aside>
}
export function NextBatchBar({ now }: { now: number }) {
  const label = nextBatchLabel(NEXT_BATCH, now)
  return label ? <p className={styles.batch} role="status">{label}</p> : null
}
export default function ProductProof() {
  return <div className={styles.proof}>
    <VideoStories />
    <section className={styles.section} id="customer-reviews" aria-labelledby="customer-reviews-heading">
      <div className={styles.sectionTop}><div><h2 id="customer-reviews-heading">From people<br />who use it.</h2></div><div className={styles.ratingBlock}><strong>{PRODUCT_REVIEW_PROOF.rating}<small>/5</small></strong><RatingStars rating={PRODUCT_REVIEW_PROOF.rating} /><span>Based on {PRODUCT_REVIEW_PROOF.count} reviews</span></div></div>
      <div className={styles.reviews}>{PRODUCT_REVIEW_PROOF.reviews.map(r => <article key={r.name} className={styles.review}><RatingStars rating={r.rating} /><blockquote>“{r.quote}”</blockquote><div><strong>{r.name}</strong><span>✓ Verified purchase</span></div><p>{r.flavor} · <time dateTime={r.date}>{new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(r.date))}</time></p></article>)}</div>
      <div className={styles.reviewFoot}><p>Selected customer reviews. Overall rating includes all published ratings.<br />Loox rating checked November 18, 2026.</p><a href={PRODUCT_REVIEW_PROOF.source} target="_blank" rel="noopener noreferrer">Read all {PRODUCT_REVIEW_PROOF.count} reviews</a></div>
    </section>
    <section className={`${styles.section} ${styles.how}`} aria-labelledby="how-heading"><h2 id="how-heading">How to use MOTION</h2><ol className={styles.steps}><li><span>01</span><h3>Tuck it in.</h3><p>{PRODUCT_USAGE_STEPS[0]}</p></li><li><span>02</span><h3>Swallow normally.</h3><p>{PRODUCT_USAGE_STEPS[1]}</p></li><li><span>03</span><h3>Remove and discard.</h3><p>{PRODUCT_USAGE_STEPS[2]}</p></li></ol><p className={styles.fine}>40mg caffeine per pouch. Adults 18+. Read and follow the full directions, limits and warnings on the product label.</p></section>
    <section className={styles.section} aria-labelledby="comparison-heading"><h2 id="comparison-heading">Know what<br />you’re choosing</h2><div className={styles.tableScroll} role="region" aria-label="Product comparison, scroll horizontally on small screens" tabIndex={0}><table className={styles.comparison}><caption>Comparison per pouch or can, as specified below.</caption><thead><tr><th scope="col">Per serving</th><th scope="col">MOTION</th><th scope="col">Nicotine pouch<small>3mg example</small></th><th scope="col">Energy drink<small>Red Bull Original</small></th></tr></thead><tbody><tr><th scope="row">Format</th><td>Pouch</td><td>Pouch</td><td>Drink</td></tr><tr><th scope="row">Serving compared</th><td>1 pouch</td><td>1 pouch</td><td>8.4 fl oz can</td></tr><tr><th scope="row">Nicotine</th><td>0mg</td><td>3mg</td><td>0mg</td></tr><tr><th scope="row">Caffeine</th><td>40mg</td><td>0mg</td><td>80mg</td></tr><tr><th scope="row">A drink to carry</th><td>No</td><td>No</td><td>Yes</td></tr></tbody></table></div><p className={styles.fine}>Nicotine pouch values use a 3mg, caffeine-free example. Formulas and serving sizes vary. No claim of equivalent effects or health benefits.</p><p className={styles.sources}>Product information: <a href="/science">MOTION label</a><a href="https://www.zyn.com/gb/en/blog/what-does-zyn-contain.html" target="_blank" rel="noopener noreferrer">Nicotine pouch reference</a><a href="https://www.redbull.com/us-en/energydrink/products/red-bull-energy-drink-ingredients-list" target="_blank" rel="noopener noreferrer">Red Bull</a></p></section>
  </div>
}

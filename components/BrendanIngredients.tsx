'use client'

import { useRef, useState } from 'react'
import { productFacts } from '@/lib/product-facts'
import styles from './BrendanLanding.module.css'

export default function BrendanIngredients() {
  const track = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(0)

  const move = (direction: number) => {
    const rail = track.current
    if (!rail) return
    const cards = Array.from(rail.children) as HTMLElement[]
    const next = Math.max(0, Math.min(cards.length - 1, active + direction))
    rail.scrollTo({ left: cards[next].offsetLeft - cards[0].offsetLeft, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
  }

  return <section className={`${styles.container} ${styles.ingredients}`} id="motion-ingredients" aria-labelledby="ingredients-heading">
    <div className={styles.ingredientsIntro}>
      <p className={styles.eyebrow}>KNOW YOUR POUCH</p>
      <h2 id="ingredients-heading">WHAT’S<br />IN MOTION.</h2>
      <p>Eight active ingredients. One nicotine-free formula, in every flavor.</p>
      <div className={styles.ingredientFacts}><span>40 MG NATURAL CAFFEINE</span><span>ZERO NICOTINE</span><span>20 POUCHES PER CAN</span><span>THREE FLAVORS</span></div>
      <a href="/science">EXPLORE THE INGREDIENTS</a>
    </div>
    <div className={styles.ingredientGallery}>
      <div id="brendan-ingredient-cards" className={styles.ingredientTrack} ref={track} role="region" aria-label="MOTION ingredients" tabIndex={0} onScroll={() => {
        const rail = track.current
        if (!rail) return
        const card = rail.children[0] as HTMLElement | undefined
        if (card) setActive(Math.min(productFacts.length - 1, Math.round(rail.scrollLeft / (card.offsetWidth + 16))))
      }}>
        {productFacts.map(fact => <article className={styles.ingredientCard} key={fact.name}>
          <div className={styles.ingredientCopy}><h3>{fact.name}</h3><span>{fact.amount ? `${fact.amount} ${fact.unit}` : 'NATURAL CAFFEINE*'}</span><p>{fact.detail}</p></div>
        </article>)}
      </div>
      <div className={styles.carouselControls}><span aria-live="polite">{active + 1} / {productFacts.length}</span><div><button type="button" aria-label="Previous ingredient" aria-controls="brendan-ingredient-cards" disabled={active === 0} onClick={() => move(-1)}>Previous</button><button type="button" aria-label="Next ingredient" aria-controls="brendan-ingredient-cards" disabled={active === productFacts.length - 1} onClick={() => move(1)}>Next</button></div></div>
      <p className={styles.ingredientFootnote}>*40mg combined from guarana seed extract and green coffee bean extract per pouch.</p>
    </div>
  </section>
}

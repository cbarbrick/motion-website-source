'use client'

import Image from 'next/image'
import { useId, useRef, useState } from 'react'
import styles from './MafiaPrizeGallery.module.css'

const photos = [
  { src: '/mafia/elites/steve-motion-grill-chain-v2.webp', width: 1122, height: 1402, label: 'Steve with MOTION grill and chain', alt: 'AI-created campaign portrait of SteveWillDoIt with a MOTION grill and chain, with jewelry enlarged for display' },
  { src: '/mafia/prize/diamond-chain-upright-v2.png', width: 1161, height: 1354, label: 'Full chain', alt: 'Straight silver woven chain with a diamond MOTION pendant in a black presentation case' },
  { src: '/mafia/prize/diamond-emblem-closeup-approved.png', width: 1161, height: 1354, label: 'MOTION emblem close-up', alt: 'Close-up of the MOTION emblem with white diamond letters, dark black diamonds and a blue stone border' },
]

export default function MafiaPrizeGallery() {
  const track = useRef<HTMLDivElement>(null)
  const trackId = useId()
  const [selected, setSelected] = useState(0)

  function show(index: number) {
    const element = track.current
    if (!element) return
    const next = Math.max(0, Math.min(photos.length - 1, index))
    element.scrollTo({
      left: next * element.clientWidth,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
  }

  return <div className={styles.gallery} role="region" aria-roledescription="carousel" aria-label="Diamond MOTION chain photos">
    <div
      id={trackId}
      ref={track}
      className={styles.track}
      tabIndex={0}
      aria-label="Scroll to view Steve, the full chain and emblem close-up"
      onScroll={event => {
        const element = event.currentTarget
        if (element.clientWidth) setSelected(Math.max(0, Math.min(photos.length - 1, Math.round(element.scrollLeft / element.clientWidth))))
      }}
      onKeyDown={event => {
        const next = event.key === 'ArrowRight' ? selected + 1 : event.key === 'ArrowLeft' ? selected - 1 : event.key === 'Home' ? 0 : event.key === 'End' ? photos.length - 1 : null
        if (next === null) return
        event.preventDefault()
        show(next)
      }}
    >
      {photos.map((photo, index) => <figure key={photo.src} className={styles.slide} role="group" aria-roledescription="slide" aria-label={`${photo.label}, ${index + 1} of ${photos.length}`}>
        <Image src={photo.src} alt={photo.alt} width={photo.width} height={photo.height} sizes="(max-width: 760px) 100vw, 640px" unoptimized />
      </figure>)}
    </div>
    <div className={styles.controls}>
      <button type="button" className={styles.arrow} aria-label="Previous chain photo" aria-controls={trackId} disabled={selected === 0} onClick={() => show(selected - 1)}>
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="m14 5-7 7 7 7" /></svg>
      </button>
      <div className={styles.dots} aria-label="Choose chain photo">
        {photos.map((photo, index) => <button key={photo.src} type="button" aria-label={`View ${photo.label.toLowerCase()}`} aria-pressed={selected === index} aria-controls={trackId} onClick={() => show(index)}><span /></button>)}
      </div>
      <button type="button" className={styles.arrow} aria-label="Next chain photo" aria-controls={trackId} disabled={selected === photos.length - 1} onClick={() => show(selected + 1)}>
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="m10 5 7 7-7 7" /></svg>
      </button>
    </div>
    <p className={styles.disclaimer}>Jewelry enlarged for display.</p>
  </div>
}

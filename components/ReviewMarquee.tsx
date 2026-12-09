'use client'

import { useEffect, useState } from 'react'

export interface MarqueeReview {
  name: string
  quote: string
  stars?: number
  initial?: string
}

function Stars({ n = 5 }: { n?: number }) {
  return (
    <span className="stars" aria-label={`${n} out of 5 stars`}>
      {Array.from({ length: n }).map((_, i) => (
        <span key={i}>&#9733;</span>
      ))}
    </span>
  )
}

// Horizontal infinite-scroll marquee of reviews (reuses the .rev-marquee / .rev-track / .rev
// system in globals.css — the keyframe shifts -33.333%, so the list is tripled to loop
// seamlessly). Cards are clickable → full-review popup. Pauses on hover and while the popup is
// open; reduced-motion users get a static, manually scrollable strip (handled in CSS).
export default function ReviewMarquee({ reviews }: { reviews: MarqueeReview[] }) {
  const [active, setActive] = useState<MarqueeReview | null>(null)

  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setActive(null) }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [active])

  if (!reviews.length) return null

  const loop = [...reviews, ...reviews, ...reviews]

  return (
    <>
      <div className={`rev-marquee rev-marquee-slow${active ? ' paused' : ''}`}>
        <div className="rev-track">
          {loop.map((r, i) => (
            <button
              type="button"
              className="rev rev-card"
              key={i}
              onClick={() => setActive(r)}
              aria-label={`Read ${r.name}'s full review`}
            >
              <Stars n={r.stars ?? 5} />
              <p>&ldquo;{r.quote}&rdquo;</p>
              <div className="who">
                <div className="av"><span className="av-slash">{'///'}</span></div>
                <div><b>{r.name}</b><span>Verified buyer</span></div>
              </div>
              <span className="rev-card-more">Read review</span>
            </button>
          ))}
        </div>
      </div>

      {active && (
        <div className="rev-modal" role="dialog" aria-modal="true" aria-label="Customer review" onClick={() => setActive(null)}>
          <div className="rev-modal-card" onClick={(e) => e.stopPropagation()}>
            <button className="rev-modal-x" aria-label="Close" onClick={() => setActive(null)}>&times;</button>
            <Stars n={active.stars ?? 5} />
            <p className="rev-modal-quote">&ldquo;{active.quote}&rdquo;</p>
            <div className="who">
              <div className="av"><span className="av-slash">{'///'}</span></div>
              <div><b>{active.name}</b><span>Verified buyer</span></div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

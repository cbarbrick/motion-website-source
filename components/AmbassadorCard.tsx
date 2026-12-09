'use client'

import { useState, useEffect, useRef } from 'react'
import Image from 'next/image'

interface Stat { label: string; value: string }
interface Props {
  name: string
  role: string
  img: string
  pos: string
  stats: Stat[]
  index?: number
}

export default function AmbassadorCard({ name, role, img, pos, stats, index = 0 }: Props) {
  const [flipped, setFlipped] = useState(false)
  const [peeked, setPeeked] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          // stagger each card by 120ms per index
          const timer = setTimeout(() => setPeeked(true), index * 120)
          observer.disconnect()
          return () => clearTimeout(timer)
        }
      },
      { threshold: 0.4 }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [index])

  const classes = ['rcard-wrap', flipped ? 'flipped' : '', peeked ? 'peek' : '']
    .filter(Boolean).join(' ')

  return (
    <div className={classes} ref={wrapRef} onClick={() => setFlipped(f => !f)}>
      <div className="rcard-inner">

        {/* FRONT */}
        <div className="rcard-front">
          <div className="rcard-photo">
            <Image
              src={img}
              alt={name}
              fill
              style={{ objectFit: 'cover', objectPosition: pos }}
              sizes="(max-width: 860px) 50vw, 25vw"
            />
          </div>
          <div className="rcard-overlay">
            <h3>{name}</h3>
            <div className="role">{role}</div>
            <div className="rcard-hint">Tap to reveal stats</div>
          </div>
        </div>

        {/* BACK */}
        <div className="rcard-back">
          <div className="cb-slash">/</div>
          <div className="cb-brand">Motion</div>
          <div className="cb-name">{name}</div>
          <div className="cb-role">{role}</div>
          <div className="cb-line" />
          <div className="cb-stats">
            {stats.map(s => (
              <div key={s.label} className="cb-stat">
                <span className="cb-stat-val">{s.value}</span>
                <span className="cb-stat-label">{s.label}</span>
              </div>
            ))}
          </div>
          <div className="cb-badge">Ambassador</div>
        </div>

      </div>
    </div>
  )
}

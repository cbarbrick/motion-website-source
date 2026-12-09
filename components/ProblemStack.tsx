'use client'

import { useState, useRef } from 'react'

const X = () => (
  <svg viewBox="0 0 12 12" width="13" height="13" fill="none" aria-hidden="true">
    <path d="M2 2l8 8M10 2l-8 8" stroke="#ff8d8d" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
)

const PROBLEMS = [
  {
    title: 'The coffee crash',
    cons: [
      'Hard crash after 60–90 min',
      'Jitters and anxiety spike',
      'Dehydrates you over time',
      'Caffeine dependency cycle',
      'Needs prep: cups, brewing, mess',
    ],
  },
  {
    title: 'Energy-drink jitters',
    cons: [
      'Sugar crash on top of caffeine crash',
      'Synthetic dyes and artificial additives',
      '150+ empty calories per can',
      'Hands shaking from overdose',
      'Not discreet: impossible to hide',
    ],
  },
  {
    title: "Nicotine you don't need",
    cons: [
      'Addictive from the very first use',
      'Withdrawal when you try to stop',
      'No real nootropic benefit',
      'Long-term cardiovascular risk',
      'Keeps you hooked, not focused',
    ],
  },
]

export default function ProblemStack() {
  const [order, setOrder] = useState([0, 1, 2])
  const [dragX, setDragX] = useState(0)
  const touchStartX = useRef(0)
  const isDragging = useRef(false)

  const advance = () => setOrder(prev => [...prev.slice(1), prev[0]])
  const retreat = () => setOrder(prev => [prev[prev.length - 1], ...prev.slice(0, -1)])

  const onTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX
    isDragging.current = true
  }
  const onTouchMove = (e: React.TouchEvent) => {
    if (!isDragging.current) return
    setDragX(e.touches[0].clientX - touchStartX.current)
  }
  const onTouchEnd = () => {
    isDragging.current = false
    if (dragX < -50) advance()
    else if (dragX > 50) retreat()
    setDragX(0)
  }

  const activeIdx = order[0]

  return (
    <div className="prob-stack" style={{ marginBottom: 34 }}>
      {order.map((cardIdx, stackPos) => {
        const p = PROBLEMS[cardIdx]
        const isTop = stackPos === 0
        const peek = Math.min(stackPos, 2)
        const dragging = isTop && dragX !== 0
        const topTransform = isTop
          ? `translateX(${dragX}px) translateY(0px) rotate(${dragX * 0.018}deg) scale(1)`
          : `translateY(${peek * 22}px) scale(${1 - peek * 0.032})`
        return (
          <div
            key={cardIdx}
            className="prob-card"
            style={{
              zIndex: PROBLEMS.length - stackPos,
              transform: topTransform,
              opacity: stackPos === 0 ? 1 : stackPos === 1 ? 0.72 : stackPos === 2 ? 0.44 : 0,
              transition: dragging ? 'none' : 'transform .38s cubic-bezier(.25,.46,.45,.94), opacity .38s',
              cursor: isTop ? 'grab' : 'default',
              userSelect: 'none',
              pointerEvents: stackPos > 2 ? 'none' : 'auto',
            }}
            onTouchStart={isTop ? onTouchStart : undefined}
            onTouchMove={isTop ? onTouchMove : undefined}
            onTouchEnd={isTop ? onTouchEnd : undefined}
            onClick={isTop ? advance : undefined}
          >
            <h4>{p.title}</h4>
            <ul className="cons-list">
              {p.cons.map(con => (
                <li key={con}><X />{con}</li>
              ))}
            </ul>
          </div>
        )
      })}
      <div className="deck-nav">
        {PROBLEMS.map((_, i) => (
          <span key={i} className={`deck-dot${activeIdx === i ? ' active' : ''}`} />
        ))}
      </div>
    </div>
  )
}

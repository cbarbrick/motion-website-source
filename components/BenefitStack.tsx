'use client'

import { useState, useRef } from 'react'

const BENEFITS = [
  {
    title: 'Laser focus',
    body: 'Alpha-GPC and Citicoline fuel the neurotransmitters behind sharp, sustained attention.',
  },
  {
    title: 'Clean energy',
    body: 'Guarana seed extract and green coffee bean extract provide 40mg of natural caffeine per pouch combined.',
  },
  {
    title: 'Mental clarity',
    body: 'L-Theanine pairs with caffeine to keep you calm and clear, not wired and scattered.',
  },
  {
    title: 'Steady energy',
    body: 'Rhodiola and Ginseng help your body resist fatigue so focus holds all the way through.',
  },
  {
    title: 'Nicotine-free',
    body: 'All the pouch benefits, none of the dependency. Nicotine-free. Ever.',
  },
  {
    title: 'Easy to carry',
    body: 'A compact pouch format with no mixing or preparation. Follow the directions and warnings on your can.',
  },
]

export default function BenefitStack() {
  const [order, setOrder] = useState([0, 1, 2, 3, 4, 5])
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
    <div className="bstack">
      {order.map((cardIdx, stackPos) => {
        const b = BENEFITS[cardIdx]
        const isTop = stackPos === 0
        const peek = Math.min(stackPos, 2)
        const dragging = isTop && dragX !== 0
        const topTransform = isTop
          ? `translateX(${dragX}px) translateY(0px) rotate(${dragX * 0.018}deg) scale(1)`
          : `translateY(${peek * 22}px) scale(${1 - peek * 0.032})`
        return (
          <div
            key={cardIdx}
            className="benefit"
            style={{
              zIndex: BENEFITS.length - stackPos,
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
            <div className="ic"><span className="ic-slash">{'///'}</span></div>
            <h3>{b.title}</h3>
            <p>{b.body}</p>
          </div>
        )
      })}
      <div className="deck-nav">
        {BENEFITS.map((_, i) => (
          <span key={i} className={`deck-dot${activeIdx === i ? ' active' : ''}`} />
        ))}
      </div>
    </div>
  )
}

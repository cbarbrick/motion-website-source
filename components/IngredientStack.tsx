'use client'

import { useState, useRef } from 'react'
import Image from 'next/image'

const INGREDIENTS = [
  {
    img: '/ingredients/guarana.png',
    name: 'Guarana seed extract',
    body: 'A source of natural caffeine. Together with green coffee bean extract, provides 40mg of natural caffeine per pouch combined.',
  },
  {
    img: '',
    name: 'Green coffee bean extract',
    body: 'A source of natural caffeine. Together with guarana seed extract, provides 40mg of natural caffeine per pouch combined.',
  },
  {
    img: '/ingredients/alpha-gpc.png',
    name: 'Alpha-GPC',
    body: 'Highly bioavailable choline source supporting acetylcholine, the messenger tied to memory and focus.',
  },
  {
    img: '/ingredients/citicoline.png',
    name: 'Citicoline',
    body: 'Supports brain energy metabolism and the neurotransmitters behind attention and mental drive.',
  },
  {
    img: '/ingredients/l-theanine.png',
    name: 'L-Theanine',
    body: 'Smooths the edge off caffeine for calm, jitter-free alertness, the classic caffeine + theanine synergy.',
  },
  {
    img: '/ingredients/rhodiola.png',
    name: 'Rhodiola Rosea',
    body: 'Helps the body resist fatigue and stress, supporting endurance and mental stamina under load.',
  },
  {
    img: '/ingredients/ginseng.png',
    name: 'Panax Ginseng',
    body: 'A time-tested root used to support cognitive function, energy, and overall vitality.',
  },
  {
    img: '/ingredients/b12.png',
    name: 'Active Vitamin B12',
    body: 'Essential for energy metabolism and neurological function. Keeps the whole system running clean.',
  },
  {
    img: '/ingredients/zero-nicotine.png',
    name: 'Zero nicotine',
    body: 'Nicotine-free. The focus you want without the dependency you don\'t.',
  },
]

export default function IngredientStack() {
  const [order, setOrder] = useState(INGREDIENTS.map((_, i) => i))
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
    <div className="ing-stack">
      {order.map((cardIdx, stackPos) => {
        const ing = INGREDIENTS[cardIdx]
        const isTop = stackPos === 0
        const peek = Math.min(stackPos, 2)
        const dragging = isTop && dragX !== 0
        const topTransform = isTop
          ? `translateX(${dragX}px) translateY(0px) rotate(${dragX * 0.018}deg) scale(1)`
          : `translateY(${peek * 22}px) scale(${1 - peek * 0.032})`
        return (
          <div
            key={cardIdx}
            className="ing"
            style={{
              zIndex: INGREDIENTS.length - stackPos,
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
            <div className="b">
              {ing.img ? <Image src={ing.img} alt={ing.name} fill style={{ objectFit: 'contain' }} sizes="40px" /> :
                <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="m13 2-9 12h6l-1 8 11-13h-7V2Z" /></svg>}
            </div>
            <div>
              <h4>{ing.name}</h4>
              <p>{ing.body}</p>
            </div>
          </div>
        )
      })}
      <div className="deck-nav">
        {INGREDIENTS.map((_, i) => (
          <span key={i} className={`deck-dot${activeIdx === i ? ' active' : ''}`} />
        ))}
      </div>
    </div>
  )
}

'use client'

import { useState, useEffect } from 'react'
import Image from 'next/image'

const FLAVOR_IMAGES: Record<string, string> = {
  'Blue Raspberry': '/bluerasp-pouch-v3.png',
  'Mint':           '/mint-pouch-v3.png',
  'Mango':          '/mango-pouch-v3.png',
}

export default function BuyCan({ initialFlavor = 'Blue Raspberry' }: { initialFlavor?: string }) {
  const [flavor, setFlavor] = useState(initialFlavor)

  useEffect(() => {
    const handler = (e: Event) => setFlavor((e as CustomEvent<string>).detail)
    window.addEventListener('motion:flavor-changed', handler)
    return () => window.removeEventListener('motion:flavor-changed', handler)
  }, [])

  const src = FLAVOR_IMAGES[flavor] ?? '/bluerasp-pouch-v3.png'

  return (
    <Image
      src={src}
      alt={`MOTION ${flavor} Performance Pouches`}
      width={1254}
      height={1254}
      priority
      style={{ transition: 'opacity 0.2s ease' }}
    />
  )
}

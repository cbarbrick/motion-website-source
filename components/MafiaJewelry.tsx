'use client'

import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import styles from '@/app/motion-mafia/page.module.css'

export default function MafiaJewelry({ priority = true }: { priority?: boolean }) {
  const stage = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(true)
  const [background, setBackground] = useState(false)

  useEffect(() => {
    const element = stage.current
    if (!element) return
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.05 })
    observer.observe(element)
    const onVisibility = () => setBackground(document.hidden)
    document.addEventListener('visibilitychange', onVisibility)
    return () => { observer.disconnect(); document.removeEventListener('visibilitychange', onVisibility) }
  }, [])

  return <div ref={stage} className={styles.jewelryStage} data-paused={!visible || background}>
    <div className={styles.hangingRig}>
      <div className={styles.chainArt}>
        <Image src="/mafia/artwork/diamond-chain-transparent-v2.png" alt="Diamond MOTION chain suspended around the MOTION MAFIA logo" width={1024} height={1536} sizes="(max-width: 760px) 115vw, 620px" priority={priority} />
      </div>
      <div className={`${styles.sticker} ${styles.stickerWordmark} ${styles.hangingLogo}`} role="img" aria-label="MOTION MAFIA blackletter sticker artwork" />
    </div>
  </div>
}

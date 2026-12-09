import Link from 'next/link'
import MafiaJewelry from '@/components/MafiaJewelry'
import artworkStyles from '@/app/motion-mafia/page.module.css'
import styles from './HomeMafia.module.css'

export default function HomeMafia({ href }: { href: string }) {
  return <section className={styles.section} id="join-the-mafia" aria-labelledby="join-mafia-heading">
    <div className={styles.artwork} aria-hidden="true">
      <div className={`${artworkStyles.sticker} ${artworkStyles.stickerSkull} ${styles.skull}`} />
      <div className={`${artworkStyles.sticker} ${artworkStyles.stickerSpade} ${styles.spade}`} />
      <div className={`${artworkStyles.sticker} ${artworkStyles.stickerWordmark} ${styles.wordmark}`} />
    </div>
    <h2 className={styles.heading} id="join-mafia-heading">JOIN THE<span className={styles.srOnly}> MOTION MAFIA</span></h2>
    <MafiaJewelry priority={false} />
    <Link className={`bf-button bf-primary ${styles.join}`} href={href}>JOIN NOW</Link>
  </section>
}

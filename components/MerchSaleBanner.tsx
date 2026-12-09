import Link from 'next/link'
import styles from './MerchSaleBanner.module.css'

export default function MerchSaleBanner({ href = '/swag' }: { href?: string }) {
  return <Link href={href} className={styles.banner}>
    <span className={styles.offer}><strong>50% OFF</strong><span>CYBER MONDAY MERCH</span></span>
    <span className={styles.action}>SHOP MERCH <span aria-hidden="true">↗</span></span>
  </Link>
}

import { merchStatusLabel } from '@/lib/merch-status'
import styles from './MerchStatusBadge.module.css'

export default function MerchStatusBadge({ handle, availableForSale, onImage = false }: { handle: string; availableForSale?: boolean; onImage?: boolean }) {
  const label = merchStatusLabel(handle, availableForSale)
  return <span className={`${styles.badge}${onImage ? ` ${styles.onImage}` : ''}${label === 'Low stock' ? ` ${styles.lowStock}` : ''}`}>{label}</span>
}

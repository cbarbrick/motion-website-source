import styles from './ProductBackdrop.module.css'

/** Flavor-colored glow shared by subscription and one-time galleries. */
export default function ProductBackdrop() {
  return <div className={styles.backdrop} aria-hidden="true" />
}

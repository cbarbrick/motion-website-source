import { CAPSULE_BLENDS } from '@/lib/capsules'
import styles from './Capsules.module.css'

export default function CapsulesIngredients() {
  return (
    <div className={styles.blends}>
      {CAPSULE_BLENDS.map((blend, index) => (
        <details className={styles.blend} name="capsule-blends" key={blend.name} open={index === 0}>
          <summary>
            <span>{blend.name}</span>
            <small>{blend.ingredients.length} ingredients</small>
            <span className={styles.plus} aria-hidden="true">+</span>
          </summary>
          <ul className={styles.ingredients}>
            {blend.ingredients.map(item => (
              <li className={styles.ingredient} key={item.name}>
                <h3>{item.name}</h3>
                <p>{item.amount}</p>
              </li>
            ))}
          </ul>
        </details>
      ))}
    </div>
  )
}

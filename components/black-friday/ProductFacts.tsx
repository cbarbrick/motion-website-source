import { memo } from 'react';
import { ACTIVE_INGREDIENT_COUNT, CAFFEINE_PER_POUCH_MG } from '@/lib/black-friday/product-facts';
import styles from './ProductFacts.module.css';

const facts = [
  { value: 'ZERO', unit: '', label: 'NICOTINE. TOBACCO. MICROPLASTICS.' },
  { value: '20', unit: '', label: 'POUCHES PER CAN' },
  { value: String(CAFFEINE_PER_POUCH_MG), unit: 'MG', label: 'NATURAL CAFFEINE / POUCH' },
  { value: String(ACTIVE_INGREDIENT_COUNT), unit: '', label: 'ACTIVE INGREDIENTS' },
];

export default memo(function ProductFacts() {
  return <section className={styles.facts} aria-label="Every MOTION can">
    <div className={styles.track}>{[0, 1].map(copy => <div className={styles.group} key={copy} aria-hidden={copy === 1 ? true : undefined}>
      {facts.map(fact => <div key={fact.value}><strong>{fact.value}{fact.unit && <small>{fact.unit}</small>}</strong><span>{fact.label}</span></div>)}
    </div>)}</div>
  </section>;
});

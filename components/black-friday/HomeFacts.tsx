import { memo } from 'react';
import { Slashes } from './Brand';
import styles from './HomeFacts.module.css';

const facts = [
  '40MG NATURAL CAFFEINE',
  'ZERO NICOTINE',
  'ZERO MICROPLASTICS',
  '8 ACTIVE INGREDIENTS',
  '20 POUCHES PER CAN',
];

export default memo(function HomeFacts() {
  return <section className={styles.facts} aria-label="MOTION product facts" tabIndex={0}>
    <div className={styles.track}>
      {[0, 1].map(copy => <div className={styles.group} key={copy} aria-hidden={copy === 1 ? true : undefined}>
        {facts.map(fact => <span className={styles.fact} key={fact}>
          <span>{fact}</span><Slashes />
        </span>)}
      </div>)}
    </div>
  </section>;
});

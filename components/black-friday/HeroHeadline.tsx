import { memo } from 'react';
import styles from './HeroHeadline.module.css';

export default memo(function HeroHeadline() {
  return (
    <h1 id="hero-title" className={styles.headline} aria-label="Cyber Monday">
      {['CYBER', 'MONDAY'].map(word => (
        <span key={word} className={styles.word} data-word={word} aria-hidden="true">
          <span className={styles.face}>{word}</span>
        </span>
      ))}
    </h1>
  );
});

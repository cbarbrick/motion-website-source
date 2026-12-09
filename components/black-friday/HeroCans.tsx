'use client';

import Image from 'next/image';
import { memo, useEffect, useRef, useState } from 'react';
import styles from './HeroCans.module.css';

const CANS = ['blue', 'mint', 'mango', 'blue'] as const;

function HeroCans() {
  const layer = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const element = layer.current;
    if (!element) return;
    let visible = false;
    const sync = () => { element.dataset.paused = String(paused || !visible || document.hidden); };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    observer.observe(element);
    document.addEventListener('visibilitychange', sync);
    sync();
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', sync);
    };
  }, [paused]);

  return <>
    <div ref={layer} className={styles.layer} aria-hidden="true" data-paused="true">
      {CANS.map((flavor, index) => <div className={styles.track} key={`${flavor}-${index}`}>
        <div className={styles.tumble}>
          <Image src={`/black-friday/campaign/shop-cans/${flavor}-transparent-2026-11-06.png`} alt="" width={1363} height={1154} draggable={false} loading="eager" sizes="(max-width: 600px) 30vw, (max-width: 1000px) 25vw, 340px" />
        </div>
      </div>)}
    </div>
    <button type="button" className={`bf-film-accessibility-control ${styles.control}`} aria-pressed={paused} onClick={() => setPaused(value => !value)}>{paused ? 'Resume falling cans' : 'Pause falling cans'}</button>
  </>;
}

// The campaign clock does not restart the decorative animation.
export default memo(HeroCans);

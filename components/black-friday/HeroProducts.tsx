import Image from 'next/image';
import { memo, useEffect, useRef, useState } from 'react';
import { createHeroProductVideo } from '@/lib/hero-product-video';
import styles from './HeroProducts.module.css';

const ASSET_ROOT = '/black-friday/campaign/hero';
const POSTER = `${ASSET_ROOT}/motion-entrance-poster-2026-11-18.jpg`;

function HeroProducts() {
  const hostRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const [staticOnly, setStaticOnly] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    const video = videoRef.current;
    if (!host || !video) return;
    const size = matchMedia('(max-width: 760px)').matches ? 'mobile' : '4k';
    return createHeroProductVideo(
      host,
      video,
      `${ASSET_ROOT}/motion-entrance-${size}-2026-11-18.mp4`,
      () => setReady(true),
      () => { setReady(false); setStaticOnly(true); },
    );
  }, []);

  return (
    <div className={styles.products} data-scene-ready={ready} data-static-only={staticOnly}>
      <div
        className={styles.scene}
        ref={hostRef}
        data-hero-entrance
        role="img"
        aria-label="MOTION Mint, Mango and Blue Raspberry cans drop in, fill with pouches, close and turn upright."
      >
        <Image
          className={styles.poster}
          src={POSTER}
          alt=""
          width={3840}
          height={2160}
          sizes="(max-width: 760px) 180vw, 95vw"
          loading="eager"
          fetchPriority="high"
          quality={90}
          aria-hidden="true"
        />
        <video
          className={styles.video}
          ref={videoRef}
          width={3840}
          height={2160}
          muted
          playsInline
          preload="none"
          disablePictureInPicture
          aria-hidden="true"
        />
      </div>
      <p className={styles.caption}>NOOTROPIC PERFORMANCE POUCHES<span>ZERO NICOTINE. ALWAYS MOTION.</span><span className={styles.productDescription}>Nicotine-free dietary supplement in a pouch format</span></p>
    </div>
  );
}

export default memo(HeroProducts);

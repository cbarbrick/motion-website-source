'use client';

import Image from 'next/image';
import Link from 'next/link';
import { memo, type CSSProperties } from 'react';
import { SHOP_FLAVORS } from '@/lib/black-friday/shop-flavors';
import { ACTIVE_INGREDIENT_COUNT } from '@/lib/black-friday/product-facts';
import type { CampaignLink } from './CampaignSite';
import HomeAthletes from './HomeAthletes';
import HomeMafia from '@/components/HomeMafia';
import ProductSpin from './ProductSpin';
import styles from './HomeContent.module.css';

// Show Mint and Mango before sold-out Blue Raspberry on the homepage.
const HOME_FLAVORS = [...SHOP_FLAVORS].sort((a, b) => Number(a.theme === 'blue') - Number(b.theme === 'blue'));

// Copy and imagery retained from the existing MOTION homepage.
const FLAVOR_COPY = {
  blue: 'Berry-forward flavor with a bright finish. Your everyday, with a little more edge.',
  mint: 'Crisp, cool, and easy to come back to. A classic that goes wherever you do.',
  mango: 'Bright mango. A tropical finish. A little escape, right in your pocket.',
};

const SOCIAL_POSTS = [
  { src: '/black-friday/campaign/social-mango.webp', alt: 'SteveWillDoIt with MOTION Mango pouches', caption: 'GOOD TASTE. GREAT COMPANY.', detail: 'Mango goes wherever the day takes you.', width: 1080, height: 1350 },
  { src: '/black-friday/campaign/steve-urus-las-vegas.jpg', alt: 'SteveWillDoIt stepping out of the MOTION Lamborghini Urus in Las Vegas', caption: 'MAKE AN ENTRANCE.', detail: 'SteveWillDoIt. The MOTION Urus. Las Vegas.', width: 1365, height: 2048 },
  { src: '/black-friday/campaign/social-helicopter.jpg', alt: 'A black helicopter marked Always Forward on the tarmac', caption: 'ALWAYS FORWARD.', detail: 'Keep your next move in sight.', width: 1276, height: 718 },
  { src: '/black-friday/campaign/social-kai.webp', alt: 'Kai Kamaka III joins Team MOTION', caption: 'BUILT FOR THE NEXT ROUND.', detail: 'Kai Kamaka III. Team MOTION.', width: 1402, height: 1753 },
  { src: '/black-friday/ambassadors/brendan-allen.webp', alt: 'Brendan Allen holding MOTION pouches in the All In campaign artwork', caption: 'ALL IN. EVERY ROUND.', detail: 'Brendan Allen. Team MOTION.', width: 1080, height: 1350 },
  { src: '/black-friday/campaign/social-jet.webp', alt: 'The MOTION lifestyle aboard a private jet', caption: 'A DIFFERENT POINT OF VIEW.', detail: 'Altitude changes. Attitude doesn’t.', width: 1600, height: 2002 },
  { src: '/black-friday/campaign/social-product.jpg', alt: 'A gloved hand holding MOTION Mint pouches beneath the words Conditions don’t improve, you do', caption: 'YOU SET THE PACE.', detail: 'MOTION Mint. Ready when you are.', width: 1350, height: 1688 },
  { src: '/black-friday/campaign/social-team.jpg', alt: 'MOTION campaign portrait with the words Everybody talks until you make it', caption: 'LET YOUR WORK TALK.', detail: 'Everybody talks. Keep moving.', width: 1350, height: 1688 },
] as const;

function InstagramIcon() {
  return <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" /></svg>;
}

function HomeContent({ link }: { link: CampaignLink }) {
  return <div className={styles.content}>
    <section id="flavors" aria-label="MOTION flavors" className={styles.flavors}>
      {HOME_FLAVORS.map(flavor => <article className={styles.flavor} id={`flavor-${flavor.theme}`} key={flavor.theme} aria-labelledby={`flavor-title-${flavor.theme}`} style={{ '--flavor': flavor.color } as CSSProperties}>
        <div className={styles.flavorCopy}>
          <h2 id={`flavor-title-${flavor.theme}`}>{flavor.theme === 'blue' ? <>BLUE<br />RASPBERRY</> : flavor.label.toUpperCase()}</h2>
          <p>{FLAVOR_COPY[flavor.theme]}</p>
          <Link className={styles.shop} href={link('/shop', { flavor: flavor.label })}>Shop {flavor.label}</Link>
        </div>
        <div className={styles.product}>
          <ProductSpin label={flavor.label} theme={flavor.theme} image={`/black-friday/campaign/shop-cans/${flavor.theme}-transparent-2026-11-06.png`} />
        </div>
      </article>)}
    </section>

    <section className={styles.materials} id="materials" aria-labelledby="materials-title">
      <h2 id="materials-title">ZERO MICROPLASTICS.<span>EVEN THE POUCH.</span></h2>
      <p>MOTION is made without microplastics, from the formula to the pouch material itself.</p>
    </section>

    <section className={styles.formula} id="formula" aria-labelledby="formula-title">
      <div><h2 id="formula-title">MADE FOR<br />YOUR EVERYDAY.</h2><a className={styles.formulaLink} href="https://motionpouches.com/science" target="_blank" rel="noopener noreferrer">Explore the formula</a></div>
      <dl className={styles.specs}>
        <div><dt>Active<br />ingredients</dt><dd>{ACTIVE_INGREDIENT_COUNT}</dd></div>
        <div><dt>Natural caffeine<br />per pouch</dt><dd>40<small>mg</small></dd></div>
        <div><dt>Nicotine<br />or tobacco</dt><dd>0</dd></div>
      </dl>
    </section>

    <HomeMafia href={link('/motion-mafia')} />
    <HomeAthletes link={link} />

    <section className={styles.community} id="movement" aria-labelledby="community-title">
      <div className={styles.socialHead}>
        <div><h2 id="community-title"><a href="https://www.instagram.com/motionpouches/" target="_blank" rel="noopener noreferrer"><span>@</span>MOTIONPOUCHES</a></h2><p>The people. The places. Always in MOTION.</p></div>
        <a className={styles.follow} href="https://www.instagram.com/motionpouches/" target="_blank" rel="noopener noreferrer">Follow on Instagram</a>
      </div>
      <div className={styles.socialGrid}>
        {SOCIAL_POSTS.map(post => <a className={`${styles.socialCard}${post.width > post.height ? ` ${styles.wide}` : ''}`} key={post.src} href="https://www.instagram.com/motionpouches/" target="_blank" rel="noopener noreferrer" aria-label={`${post.alt}. Visit @motionpouches on Instagram (opens in a new tab)`}>
          <Image src={post.src} alt={post.alt} width={post.width} height={post.height} sizes="(max-width: 600px) 90vw, (max-width: 1000px) 45vw, 30vw" />
          <span className={styles.socialIcon}><InstagramIcon /></span>
          <span className={styles.socialOverlay} aria-hidden="true"><strong>{post.caption}</strong><span>{post.detail}</span><span className={styles.visit}>Explore @motionpouches</span></span>
        </a>)}
      </div>
    </section>
  </div>;
}

// This content is independent of the campaign clock.
export default memo(HomeContent);

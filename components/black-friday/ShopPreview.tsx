'use client';

import { memo, useState, type CSSProperties, type ReactNode } from 'react';
import { shopFlavor } from '@/lib/black-friday/shop-flavors';
import { CAFFEINE_SOURCE_NOTE } from '@/lib/black-friday/product-facts';
import ShopLiquid from './ShopLiquid';
import ProductBackdrop from '@/components/ProductBackdrop';
import styles from './ShopPreview.module.css';
import { ReviewSummary, TeamStrip } from '@/components/ad-team/ProductProof';
import { CustomerHelpButton } from '@/components/CustomerHelp';

const site = '';
const galleryOrder = ['can', 'label', 'on-track', 'approved'] as const;
type GalleryView = (typeof galleryOrder)[number];
const galleryPhotos = [
  { id: 'on-track', title: 'On track', alt: 'Driver in a blue and white racing suit holding a MOTION can', width: 1200, height: 1406 },
  { id: 'approved', title: 'Approved', alt: 'MOTION pouch photo with the SteveWillDoIt Approved stamp', width: 3840, height: 3840 },
] as const;

const Gallery = memo(function Gallery({ flavor }: { flavor: string }) {
  const selected = shopFlavor(flavor);
  const [view, setView] = useState<GalleryView>('can');
  const photo = galleryPhotos.find(item => item.id === view);
  const moveView = (direction: number) => setView(current => galleryOrder[(galleryOrder.indexOf(current) + direction + galleryOrder.length) % galleryOrder.length]);
  const currentTitle = photo?.title ?? (view === 'can' ? 'The can' : 'The label');
  const canSrc = `/black-friday/campaign/shop-cans/${selected.theme}-transparent-2026-11-06.png`;
  const labelSrc = '/black-friday/campaign/can-textures/back-motion-blue-v4.webp';
  return <div className={styles.gallery} id="product-gallery">
    <div className={styles.stage} data-view={view} tabIndex={0} role="group" aria-label={`Product image: ${currentTitle}`} onKeyDown={event => {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        moveView(event.key === 'ArrowLeft' ? -1 : 1);
      }
    }}>
      {!photo && <ProductBackdrop />}
      <div className={photo ? styles.photoView : styles.productView} aria-live="polite" aria-atomic="true">
        {photo ? <img key={photo.id} className={styles.photoImage} data-photo={photo.id}
          src={`/black-friday/campaign/shop-gallery/${photo.id === 'approved' ? 'approved-enhanced-1920' : photo.id}.webp`}
          srcSet={photo.id === 'approved' ? '/black-friday/campaign/shop-gallery/approved-enhanced-960.webp 960w, /black-friday/campaign/shop-gallery/approved-enhanced-1920.webp 1920w, /black-friday/campaign/shop-gallery/approved-enhanced-4k.webp 3840w' : undefined}
          sizes={photo.id === 'approved' ? '(max-width: 640px) calc(100vw - 44px), (max-width: 900px) 596px, 46vw' : undefined} alt={photo.alt}
          width={photo.width} height={photo.height} decoding="async" draggable={false} />
          : <img className={view === 'label' ? styles.labelImage : styles.canImage}
            src={view === 'label' ? labelSrc : canSrc}
            alt={view === 'label' ? 'MOTION Supplement Facts, ingredients and directions' : `MOTION ${flavor} nicotine-free pouch can`}
            width={view === 'label' ? 1536 : 1363} height={view === 'label' ? 1536 : 1154} draggable={false} fetchPriority="high" />}
      </div>
    </div>
    <div className={styles.viewSwitch} role="group" aria-label="Product views">
      <button type="button" aria-label="The can" aria-pressed={view === 'can'} onClick={() => setView('can')}>
        <span className={styles.thumbnail}><img src={canSrc} alt="" width={1363} height={1154} decoding="async" /></span>
      </button>
      <button type="button" aria-label="The label" aria-pressed={view === 'label'} onClick={() => setView('label')}>
        <span className={styles.thumbnail}><img src={labelSrc} alt="" width={1536} height={1536} loading="lazy" decoding="async" /></span>
      </button>
      {galleryPhotos.map(item => <button key={item.id} type="button" aria-label={item.title} aria-pressed={view === item.id} onClick={() => setView(item.id)}>
        <span className={`${styles.thumbnail} ${styles.photoThumbnail}`}><img src={`/black-friday/campaign/shop-gallery/${item.id === 'approved' ? 'approved-enhanced' : item.id}-thumb.webp`} alt="" width={240} height={item.id === 'on-track' ? 281 : 240} loading="lazy" decoding="async" /></span>
      </button>)}
    </div>
    <div className={styles.galleryFooter}>
      {photo && <a href={`/black-friday/campaign/shop-gallery/${photo.id === 'approved' ? 'approved-enhanced-4k' : photo.id}.webp`} target="_blank" rel="noreferrer" aria-label={`View ${photo.title.toLowerCase()} photo full size (opens in a new tab)`}>View full photo</a>}
      <a href={`${site}/science`}>Inside every pouch</a>
    </div>
  </div>;
});

const ShopDetails = memo(function ShopDetails() {
  return <section className={styles.details} aria-labelledby="shop-details-title">
    <div><h2 id="shop-details-title">Built for<br /><span>your everyday.</span></h2><p>Eight active ingredients. Three distinct flavors. The same MOTION formula in every pouch.</p><a className={styles.detailLink} href={`${site}/science`}>Explore the ingredients</a></div>
    <div className={styles.accordions}>
      <details open><summary>What’s in every pouch?<span aria-hidden="true" /></summary><p>Guarana seed extract (natural caffeine), green coffee bean extract (natural caffeine), Alpha-GPC, L-theanine, citicoline, Panax ginseng, Rhodiola rosea, and vitamin B12. {CAFFEINE_SOURCE_NOTE} See the listed amounts and label on <a href={`${site}/science`}>What’s inside</a>.</p></details>
      <details><summary>Made without microplastics<span aria-hidden="true" /></summary><p>Zero microplastics in the finished product, including the pouch material. Zero nicotine and zero tobacco, too.</p></details>
      <details><summary>How does the first-box offer work?<span aria-hidden="true" /></summary><p>Your first-box savings are included in the price shown above, so there’s no code to type. Offers apply automatically for all customers. Your monthly renewal price is shown before checkout.</p></details>
      <details><summary>Make your subscription yours<span aria-hidden="true" /></summary><p>Your chosen box is delivered monthly. First-box and renewal prices appear above before checkout. Skip or cancel through <a href={`${site}/account`}>your account</a>.</p></details>
      <details><summary>Questions about your order?<span aria-hidden="true" /></summary><p>Get help with your order, tracking, or subscription. <a href={`${site}/faq`}>Visit the help center</a> or contact <a href="mailto:info@motionbrand.com">info@motionbrand.com</a>.</p></details>
    </div>
  </section>;
});

export default function ShopPreview({ flavor, children }: { flavor: string; children: ReactNode }) {
  const selected = shopFlavor(flavor);
  return <div className={styles.page} style={{ '--shop-accent': selected.color } as CSSProperties}>
    <div className={styles.backdrop} aria-hidden="true"><ShopLiquid color={selected.color} /></div>
    <section className={styles.productGrid} id="buy" aria-labelledby="builder-heading">
      <div className={styles.heading}><p className={styles.productEyebrow}>NOOTROPIC PERFORMANCE POUCHES</p><h1 id="builder-heading">MOTION {flavor}</h1><ReviewSummary /><p className={styles.productIntro}>Nicotine-free dietary supplement in a pouch format</p><p className={styles.productIntro}>40mg caffeine per pouch. 20 pouches per can.</p></div>
      <Gallery key={flavor} flavor={flavor} />
      <div className={styles.purchasePanel}>{children}
        <div className={styles.policies}><a href="https://shop.motionpouches.com/policies/shipping-policy">Shipping</a><a href="https://shop.motionpouches.com/policies/refund-policy">Returns</a><a href={`${site}/account`}>Manage subscription</a><CustomerHelpButton mode="support" /></div>
      </div>
    </section>
    <TeamStrip />
    <ShopDetails />
  </div>;
}

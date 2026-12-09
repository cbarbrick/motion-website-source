import { SUBSCRIPTION_ENTRIES_PER_DOLLAR } from "@/lib/campaign";
import Link from 'next/link'
import { pageMetadata } from '@/lib/site';
import type { Metadata } from 'next'
import Image from 'next/image'
import { getProduct, mainSellingPlan, getCollectionProducts } from '@/lib/shopify'
import { swagBrandedName, swagDisplayImage, swagPriceLabel } from '@/lib/swag'
import MerchImage from '@/components/MerchImage'
import MerchComparePrice from '@/components/MerchComparePrice'
import BuildABox from '@/components/BuildABox'
import BuyCan from '@/components/BuyCan'

// /steve — SteveWillDoIt partner / bio-link page. Same buy box as the homepage, plus Steve's
// section and the STEVE code framing. Kept out of the index (partner code). The motion_ref
// attribution cookie is set in middleware.ts.
export const metadata: Metadata = pageMetadata('/steve', {
  title: 'SteveWillDoIt × MOTION | 50% off your first box',
  description:
    "Steve sent you. Subscribe through Steve's link and your first box of MOTION Nicotine-Free Performance Pouches is 50% off automatically, plus Urus Giveaway entries every month. Zero Nicotine. Zero Tobacco.",
  robots: { index: false, follow: true },
  alternates: { canonical: '/steve' },
})

export default async function StevePage() {
  const [product, merch] = await Promise.all([
    getProduct(process.env.NEXT_PUBLIC_SHOPIFY_PRODUCT_HANDLE ?? 'motion-neuro-pouch'),
    getCollectionProducts(process.env.NEXT_PUBLIC_SHOPIFY_MERCH_COLLECTION ?? 'merch', 8),
  ])
  const variants = product?.variants.nodes
  const sellingPlan = mainSellingPlan(product)
  const merchPicks = merch.slice(0, 4)

  return (
    <>
      {/* PARTNER HERO */}
      <section className="steve-hero">
        <div className="steve-hero-bg" aria-hidden />
        <div className="wrap steve-hero-in">
          <div className="steve-tag">
            <span className="steve-tag-av"><Image src="/creators/steve/steve-avatar.webp" alt="SteveWillDoIt" width={40} height={40} /></span>
            <span><b>SteveWillDoIt</b> <span className="steve-tag-role">MOTION Partner</span></span>
          </div>
          <h1 className="steve-h1">Steve <span className="accent">sent you.</span></h1>
          <p className="steve-lede">
            Subscribe through Steve&rsquo;s link and your <b>first box is 50% off</b>, applied
            automatically for all customers, no code to type. Every month you stay subscribed, you&rsquo;re entered to win
            the Urus. Zero Nicotine. Zero Tobacco.
          </p>
        </div>
      </section>

      {/* BUY HERO — same product card + build-a-box as the homepage */}
      <section className="home-stage" id="buy-hero">
        <div className="wrap home-stage-grid">
          <div className="home-pcard">
            <div className="home-pcard-glow" aria-hidden />
            <span className="home-pcard-pill">Zero Nicotine. Zero Tobacco.</span>
            <div className="home-pcard-can"><BuyCan /></div>
            <div className="home-pcard-pillars" aria-label="Drive, Focus, Clarity, Momentum">
              <span>Drive</span><span>Focus</span><span>Clarity</span><span>Momentum</span>
            </div>
          </div>
          <div className="home-buy">
            <p className="eyebrow"><span className="slash">/</span>Zero Nicotine. 40mg Natural Caffeine.</p>
            <h1 className="home-buy-title">MOTION Nicotine-Free Performance Pouches</h1>
            <p className="home-buy-desc">Zero nicotine. Zero tobacco. Guarana seed extract and green coffee bean extract provide 40mg of natural caffeine per pouch combined. With L-Theanine, Alpha-GPC, Citicoline, Rhodiola, Ginseng and B12, that makes eight active ingredients in a discreet pouch. Zero sugar, zero calories.</p>
            <ul className="home-buy-bullets">
              <li>Zero Nicotine. Zero Tobacco.</li>
              <li>Zero Sugar. Zero Calories.</li>
              <li>40mg natural caffeine per pouch</li>
              <li>20 pouches per can</li>
            </ul>

            {/* Giveaway strip — eligible purchases share the same entry rate. */}
            <div className="gw-strip">
              <div className="gw-strip-l">Urus Giveaway</div>
              <p><b>Pouch subscriptions. Capsules. Merch.</b> Pouch subscriptions earn {SUBSCRIPTION_ENTRIES_PER_DOLLAR} entries per whole $1 of eligible spend. Once you have subscribed, capsules and merch, including one-time purchases, earn {SUBSCRIPTION_ENTRIES_PER_DOLLAR} entries per whole $1. Use the same email as your subscription at checkout. After checkout, two quick follow-ups lock them in. <a href="/win/rules">Official Rules</a> &middot; <a href="/win/rules#mail">No purchase necessary, free mail-in entry</a></p>
            </div>

            <BuildABox variants={variants} sellingPlan={sellingPlan} />
          </div>
        </div>
      </section>

      {/* STEVE SECTION — centered testimonial video + copy */}
      <section className="steve-about" id="steve">
        <div className="wrap steve-about-in">
          <div className="steve-video">
            <video
              src="/creators/steve/testimonial.mp4"
              poster="/creators/steve/testimonial-poster.jpg"
              controls
              playsInline
              preload="metadata"
            />
          </div>
          <div className="steve-about-copy">
            <h2>Steve &times; MOTION</h2>
            <p>Steve isn&rsquo;t a sponsor. He&rsquo;s a partner in MOTION, and this is where his crowd lands.</p>
            <p>What he told you holds: subscribe through Steve&rsquo;s link and your first box is 50% off. No code to type. Same cans, same stack. Zero Nicotine. Zero Tobacco.</p>
            <blockquote className="steve-quote">&ldquo;It just tastes awesome and you get dialed in.&rdquo;<cite>SteveWillDoIt</cite></blockquote>
            <p className="steve-fine">
              Save 50% on your <b>first subscription box</b>, or 35% on <b>one-time pouch orders</b>. Five cans renew at $44.95 every month until canceled. Shipping and taxes are calculated at checkout.
            </p>
            <a className="btn btn-primary btn-lg" href="#buy-hero">Lock in 50% off</a>
          </div>
        </div>
      </section>

      {/* STEVE × MOTION MERCH */}
      {merchPicks.length > 0 && (
        <section className="steve-merch">
          <div className="wrap">
            <div className="steve-merch-head">
              <h2>Steve &times; MOTION merch</h2>
              <Link href="/swag" className="steve-merch-all">Shop all swag</Link>
            </div>
            <div className="swag-grid">
              {merchPicks.map((p) => {
                const image = swagDisplayImage(p.handle, p.featuredImage)
                return (
                <a key={p.id} href={`/swag/${p.handle}`} className="swag-card">
                  <div className="swag-card-img">
                    {image ? (
                      <MerchImage image={image} alt={image.altText ?? p.title}
                        sizes="(max-width: 760px) 50vw, (max-width: 1100px) 33vw, 25vw" />
                    ) : (
                      <div className="swag-card-noimg" aria-hidden />
                    )}
                    {!p.availableForSale && <span className="swag-card-oos">Sold out</span>}
                  </div>
                  <div className="swag-card-body">
                    <h3>{swagBrandedName(p.title)}</h3>
                    <span className="swag-card-price"><MerchComparePrice price={p.priceRange.minVariantPrice} maxPrice={p.priceRange.maxVariantPrice} isGiftCard={p.isGiftCard} />{swagPriceLabel(p)}</span>
                  </div>
                </a>
                )
              })}
            </div>
          </div>
        </section>
      )}
    </>
  )
}

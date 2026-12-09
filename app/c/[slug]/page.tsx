import { pageMetadata } from '@/lib/site';
import type { Metadata } from 'next'
import type { CSSProperties } from 'react'
import Image from 'next/image'
import { notFound } from 'next/navigation'
import { getProduct, mainSellingPlan } from '@/lib/shopify'
import { getCreator, CREATORS } from '@/lib/creators'
import { CAFFEINE_SOURCE_NOTE, productFacts } from '@/lib/product-facts'
import BuildABox from '@/components/BuildABox'
import CreatorViral from '@/components/CreatorViral'
import BuyCan from '@/components/BuyCan'
import KlaviyoViewedProduct from '@/components/KlaviyoViewedProduct'
import { PRODUCT_USAGE, PRODUCT_USAGE_STEPS } from '@/lib/product-usage'
import { RETURN_POLICY_FAQ } from '@/lib/return-policy'

export function generateStaticParams() {
  return Object.keys(CREATORS).map((slug) => ({ slug }))
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const c = getCreator(slug)
  if (!c) return { title: 'MOTION' }
  return pageMetadata(`/c/${slug}`, {
    title: `MOTION x ${c.name}`,
    description: c.blurb,
    openGraph: { title: `MOTION x ${c.name}`, description: c.tagline, images: [c.photo] },
    twitter: { card: 'summary_large_image', title: `MOTION x ${c.name}`, description: c.tagline, images: [c.photo] },
    robots: { index: false },
  })
}

const HANDLE = process.env.NEXT_PUBLIC_SHOPIFY_PRODUCT_HANDLE ?? 'motion-neuro-pouch'

export default async function CreatorPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const c = getCreator(slug)
  if (!c) notFound()

  const product = await getProduct(HANDLE)
  const variants = product?.variants.nodes
  // Use the SAME plan as the main product page so the pricing matches exactly (30% subscribe & save
  // + first-box + volume codes). On this page it's simply branded as the creator's own discount.
  const plan = mainSellingPlan(product)

  const themeStyle = {
    ['--accent' as string]: c.accent,
    ...(c.bgPos ? { ['--cr-bg-pos' as string]: c.bgPos } : {}),
    ...(c.bgPosMobile ? { ['--cr-bg-pos-m' as string]: c.bgPosMobile } : {}),
    ...(c.avatarPos ? { ['--cr-avatar-pos' as string]: c.avatarPos } : {}),
  } as CSSProperties

  return (
    <section className={`cr${c.hideScarcity ? ' cr-no-scarcity' : ''}`} style={themeStyle}>
      {/* The promo bar is shown once at the very top via AnnounceBar (see components/AnnounceBar.tsx). */}

      {/* Faded creator photo behind the top of the page. */}
      <div className="cr-bg" aria-hidden>
        <Image src={c.photo} alt="" fill priority sizes="100vw" style={{ objectFit: 'cover' }} />
        <div className="cr-bg-fade" />
      </div>

      {/* Compact collab header (avatar = the creator's profile pic). */}
      <div className="cr-collab">
        <div className="wrap cr-collab-inner">
          <div className="cr-collab-avatar">
            <Image src={c.avatar} alt={c.name} width={200} height={200} />
          </div>
          <div className="cr-collab-text">
            <span className="cr-collab-tag">MOTION <span className="cr-x">&times;</span> {c.name}</span>
            <span className="cr-collab-sub">Collab &middot; {c.discountNote ?? <>{c.name}&rsquo;s discount, applied automatically</>}</span>
          </div>
        </div>
      </div>

      {/* Optional punchy intro over the photo ("Steve sent you." + the 40%-off line). */}
      {c.intro && (
        <div className="wrap cr-intro">
          <h2 className="cr-intro-line">{c.intro.line}</h2>
          {c.intro.deal && <p className="cr-intro-deal">{c.intro.deal}</p>}
          <p className="cr-intro-sub">{c.intro.sub}</p>
        </div>
      )}

      {/* PRODUCT FIRST — the MOTION can sits ABOVE the buy box (side by side on desktop). */}
      <div className="wrap cr-buy-section" id="get">
        <div className="cr-buy-grid">
          <div className={`cr-can${c.pcardPill || c.pcardMini ? ' cr-can-card' : ''}`}>
            <div className="cr-can-glow" aria-hidden />
            {c.pcardPill && <span className="cr-can-pill">{c.pcardPill}</span>}
            <BuyCan />
            {c.pcardMini && (
              <ul className="cr-can-mini">
                {c.pcardMini.map((m, i) => <li key={i}>{m}</li>)}
              </ul>
            )}
          </div>
          <div className="cr-buy card">
            <div className="cr-buy-head">
              {c.productTitle ? (
                <>
                  <h1 className="cr-product-title">{c.productTitle}</h1>
                  {c.productDesc && <p className="cr-product-desc">{c.productDesc}</p>}
                  {c.productBullets && (
                    <ul className="cr-product-bullets">
                      {c.productBullets.map((b, i) => <li key={i}>{b}</li>)}
                    </ul>
                  )}
                </>
              ) : (
                <>
                  <span className="cr-eyebrow">{c.discountNote ?? <>{c.name}&rsquo;s discount, applied automatically</>}</span>
                  <h1>{c.tagline}</h1>
                </>
              )}
            </div>
            {/* Exact same buy box AND plan as the regular product page — build-a-box, 30% subscribe
                & save, volume + first-box deals. Identical pricing; just branded as the creator's. */}
            <BuildABox variants={variants} sellingPlan={plan} />
          </div>
        </div>
        <div className="cr-socials">
          {c.socials.instagram && <a href={c.socials.instagram} target="_blank" rel="noopener noreferrer">Instagram</a>}
          {c.socials.youtube && <a href={c.socials.youtube} target="_blank" rel="noopener noreferrer">YouTube</a>}
          {c.socials.tiktok && <a href={c.socials.tiktok} target="_blank" rel="noopener noreferrer">TikTok</a>}
        </div>
      </div>

      {/* About the partner (v2 partner-page narrative) */}
      {c.about && (
        <section className="wrap cr-section cr-about">
          <div className="cr-about-body">
            <span className="cr-about-role">{c.about.role}</span>
            <h2>{c.about.heading}</h2>
            {c.about.paragraphs.map((p, i) => <p key={i}>{p}</p>)}
          </div>
        </section>
      )}

      {/* Quote — Fred faded into the background */}
      <div className="wrap cr-section">
        <blockquote className="cr-quote">
          <Image src={c.photo} alt="" fill sizes="(max-width: 700px) 100vw, 460px" className="cr-quote-bg" />
          <div className="cr-quote-fade" aria-hidden />
          <div className="cr-quote-body">
            <p>&ldquo;{c.quote.text}&rdquo;</p>
            <cite>{c.quote.author}</cite>
          </div>
        </blockquote>
      </div>

      {/* Testimonial */}
      <div className="wrap cr-section">
        <div className="cr-sec-head">
          <h2>Straight from {c.name}</h2>
        </div>
        <div className="cr-testimonial">
          <video
            src={c.testimonial}
            controls
            playsInline
            preload="metadata"
            poster={c.testimonialPoster}
            className="cr-testimonial-vid"
            style={{
              aspectRatio: c.testimonialAspect,
              width: c.testimonialMaxW ? `min(100%, ${c.testimonialMaxW}px)` : undefined,
            }}
          />
        </div>
      </div>

      {/* 3 reasons — placed under the testimonial video */}
      <div className="wrap cr-section">
        <div className="cr-sec-head">
          <h2>3 reasons it stays in rotation</h2>
        </div>
        <div className="cr-reasons">
          {c.reasons.map((r, i) => (
            <div key={i} className="cr-reason">
              <span className="cr-reason-num">{i + 1}</span>
              <h3>{r.title}</h3>
              <p>{r.body}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Viral showcase */}
      {c.viral.length > 0 && (
        <div className="wrap cr-section">
          <div className="cr-sec-head">
            <h2>{c.name}&rsquo;s most viral moments</h2>
          </div>
          <CreatorViral videos={c.viral} accent={c.accent} />
        </div>
      )}

      {/* ── Standard product-page sections (same as /shop) ── */}
      {/* How it works */}
      <section className="sec steps">
        <div className="wrap">
          <div className="sec-head reveal">
            <h2>In three moves</h2>
          </div>
          <div className="steprow">
            <div className="step reveal"><div className="num">01</div><h3>Tuck it in</h3><p>{PRODUCT_USAGE_STEPS[0]}</p></div>
            <div className="step reveal"><div className="num">02</div><h3>Swallow normally</h3><p>{PRODUCT_USAGE_STEPS[1]}</p></div>
            <div className="step reveal"><div className="num">03</div><h3>Remove and discard</h3><p>{PRODUCT_USAGE_STEPS[2]}</p></div>
          </div>
        </div>
      </section>

      {/* The stack & the facts */}
      <section className="sec">
        <div className="wrap">
          <div className="sec-head reveal">
            <h2>The stack &amp; the facts</h2>
            <p>Eight active ingredients, including two sources of natural caffeine.</p>
          </div>
          <div className="facts-grid">
            <div className="facts reveal">
              <h3>Ingredients per pouch</h3>
              <div className="ss"><span>Serving Size: 1 pouch</span><span>Servings: 20</span></div>
              <div className="head"><span>Ingredient</span><span>Amount or role</span></div>
              <table>
                <tbody>
                  {productFacts.map(ingredient => <tr key={ingredient.name}>
                    <td>{ingredient.name}</td>
                    <td>{ingredient.purpose ?? `${ingredient.amount} ${ingredient.unit}`}</td>
                  </tr>)}
                </tbody>
              </table>
              <p style={{ marginTop: 10, fontSize: 12 }}>{CAFFEINE_SOURCE_NOTE} <a href="/science#label">View the full product label.</a></p>
            </div>
            <div className="stacklist">
              <div className="ing reveal"><div className="b"><Image src="/ingredients/guarana.png" alt="Guarana seed extract" fill style={{ objectFit: 'contain' }} sizes="40px" /></div><div><h4>Guarana seed extract</h4><p>A source of natural caffeine.</p></div></div>
              <div className="ing reveal"><div className="b"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="m13 2-9 12h6l-1 8 11-13h-7V2Z" /></svg></div><div><h4>Green coffee bean extract</h4><p>A source of natural caffeine.</p></div></div>
              <div className="ing reveal"><div className="b"><Image src="/ingredients/b12.png" alt="Vitamin B12 (Methylated)" fill style={{ objectFit: 'contain' }} sizes="40px" /></div><div><h4>Vitamin B12 (Methylated)</h4><p>Supports natural energy and focus.</p></div></div>
              <div className="ing reveal"><div className="b"><Image src="/ingredients/alpha-gpc.png" alt="Alpha-GPC" fill style={{ objectFit: 'contain' }} sizes="40px" /></div><div><h4>Alpha-GPC</h4><p>Supports memory, learning, and sharp mental processing.</p></div></div>
              <div className="ing reveal"><div className="b"><Image src="/ingredients/citicoline.png" alt="Citicoline" fill style={{ objectFit: 'contain' }} sizes="40px" /></div><div><h4>Citicoline</h4><p>Fuels focus and attention via healthy brain energy.</p></div></div>
              <div className="ing reveal"><div className="b"><Image src="/ingredients/l-theanine.png" alt="L-Theanine" fill style={{ objectFit: 'contain' }} sizes="40px" /></div><div><h4>L-Theanine</h4><p>Smooths caffeine into calm, jitter-free focus.</p></div></div>
              <div className="ing reveal"><div className="b"><Image src="/ingredients/rhodiola.png" alt="Rhodiola Rosea" fill style={{ objectFit: 'contain' }} sizes="40px" /></div><div><h4>Rhodiola Rosea</h4><p>Adaptogen for endurance and resistance to fatigue.</p></div></div>
              <div className="ing reveal"><div className="b"><Image src="/ingredients/ginseng.png" alt="Panax Ginseng" fill style={{ objectFit: 'contain' }} sizes="40px" /></div><div><h4>Panax Ginseng</h4><p>Time-tested support for energy, stamina, and clarity.</p></div></div>
            </div>
          </div>
        </div>
      </section>

      {/* Proof row (v2 partner-page) */}
      {c.proof && (
        <div className="cr-proof">
          <div className="wrap cr-proof-grid">
            {c.proof.items.map((it, i) => (
              <div className="cr-proof-item" key={i}>
                <div className="cr-proof-k">{it.k}</div>
                <div className="cr-proof-v">{it.v}</div>
              </div>
            ))}
            {c.proof.moreLabel && (
              <div className="cr-proof-more">Every active is on the can. <a href={c.proof.moreHref ?? '/science'}>{c.proof.moreLabel}</a></div>
            )}
          </div>
        </div>
      )}

      {/* FAQ */}
      <section className="sec" id="faq">
        <div className="wrap">
          <div className="sec-head reveal">
            <h2>Fast answers</h2>
          </div>
          <div className="faq">
            {(c.faqs ?? [
              { q: 'Is MOTION really nicotine-free?', a: 'Yes, 100% nicotine-free. It has eight active ingredients. Guarana seed extract and green coffee bean extract provide 40mg of natural caffeine per pouch combined.' },
              { q: 'How does the energy feel?', a: 'Clean caffeine paired with L-theanine and adaptogens gives a steady, even lift that tapers down smooth.' },
              { q: 'How do I use MOTION?', a: PRODUCT_USAGE },
              { q: `How does ${c.name}’s discount work?`, a: 'It’s applied automatically on this page, no code to type. Subscribe to lock in your member price on every delivery, with your first box discounted on top. Orders of 3 cans or more ship free. Skip, swap flavors, or cancel anytime.' },
              { q: 'What’s your return policy?', a: RETURN_POLICY_FAQ },
            ]).map((f, i) => (
              <details key={i} className="q reveal"><summary>{f.q}<span className="pm">+</span></summary><div className="a">{f.a}</div></details>
            ))}
          </div>
        </div>
      </section>

      <KlaviyoViewedProduct
        name="MOTION Performance Pouches"
        id={product?.id}
        price={variants?.[0] ? parseFloat(variants[0].price.amount) : 0}
        url={`/c/${c.slug}`}
        image={c.hero}
      />
    </section>
  )
}

'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { blackFridayActive, onceSalePerCan, subscriptionSalePerCan } from '@/lib/black-friday-offer';
import { campaignState, remainingTime } from '@/lib/black-friday/black-friday';
import type { ProductVariant } from '@/lib/types';
import { CookieSettingsButton } from '@/components/PrivacyControls';
import { klIdentify } from '@/lib/klaviyo';
import FormHoneypot from '@/components/FormHoneypot';
import { Logo, SlashedPrice } from './Brand';
import HeroProducts from './HeroProducts';
import HeroHeadline from './HeroHeadline';
import HomeContent from './HomeContent';
import HomeFacts from './HomeFacts';
import CampaignHeader from './CampaignHeader';
import BoxBuilder from './BoxBuilder';
import offerStyles from './OfferVisual.module.css';
import newsletterStyles from './Newsletter.module.css';
import type { ShopSelection } from '@/lib/shop-selection';

type Props = Partial<ShopSelection> & { page: 'home' | 'shop' | 'athletes'; initialNow: number; existing: boolean; children?: ReactNode; shopProof?: ReactNode; variants?: ProductVariant[] };
export type CampaignLink = (path: string, options?: Record<string, string>) => string;


function Newsletter({ existing, activeDrop }: { existing: boolean; activeDrop: ReturnType<typeof campaignState>['activeDrop'] }) {
  const [saved, setSaved] = useState(false);
  const [sms, setSms] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [company, setCompany] = useState('');
  return <section id="updates" aria-labelledby="updates-title" className={`${newsletterStyles.section} bf-section-pad`}>
    <div><p className="bf-eyebrow">{activeDrop ? "TODAY ONLY. UNTIL 4 P.M. EASTERN." : "CYBER MONDAY WITH MOTION"}</p><h2 id="updates-title">{saved ? <>YOU’RE<br />ON THE LIST.</> : activeDrop ? <>GET THE<br />DROP.</> : <>STAY IN<br />THE KNOW.</>}</h2></div>
    <div className={newsletterStyles.content}>
      {saved ? <p role="status">Your signup has been received. Check your inbox for any confirmation needed to complete it.</p> : <>
        <p>{activeDrop ? <>Buy 5+ cans. Get 1 extra free.<br />Today, noon–4 p.m. Eastern.</> : "Get Cyber Monday updates from MOTION, straight to your inbox."}</p>
        {!existing && <p className="bf-alert-sub-offer">New here? Save on your first subscription box.</p>}
        <form onSubmit={async event => {
          event.preventDefault();
          if (busy) return;
          const form = new FormData(event.currentTarget);
          const email = String(form.get('email') ?? '').trim();
          const digits = String(form.get('phone') ?? '').replace(/\D/g, '');
          if (sms && !(digits.length === 10 || (digits.length === 11 && digits.startsWith('1')))) { setError('Enter a valid US mobile number.'); return; }
          setError(''); setBusy(true);
          try {
            const response = await fetch('/api/black-friday/subscribe', {
              method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ email, emailConsent: form.get('consent') === 'on', smsConsent: sms,
                ...(sms ? { phone: digits.length === 10 ? `+1${digits}` : `+${digits}` } : {}),
                existing: form.get('existing') === 'on', company }),
            });
            const result = await response.json();
            if (!response.ok || !result.ok) throw new Error(result.error || 'Signup is unavailable right now. Please try again.');
            if (!company) klIdentify({ email: email.toLowerCase() });
            setSaved(true);
          } catch (error) { setError(error instanceof Error ? error.message : 'Please try again.'); }
          finally { setBusy(false); }
        }}>
          <FormHoneypot value={company} onChange={setCompany} />
          <label htmlFor="alert-email">Email address</label><input id="alert-email" name="email" type="email" autoComplete="email" placeholder="you@email.com" required />
          <label className="bf-check-row"><input name="existing" type="checkbox" defaultChecked={existing} />I’m already a MOTION subscriber.</label>
          <label className="bf-check-row"><input type="checkbox" checked={sms} onChange={event => setSms(event.target.checked)} />Also send me MOTION updates by text.</label>
          {sms && <><label htmlFor="alert-phone">Mobile number</label><input id="alert-phone" name="phone" type="tel" autoComplete="tel" placeholder="(555) 555-0123" required /><p className="bf-legal">By selecting text alerts, you agree to recurring automated marketing texts from MOTION at the number provided. Consent is not a condition of purchase. Message and data rates may apply. Reply STOP to unsubscribe or HELP for help.</p></>}
          <label className="bf-check-row"><input name="consent" type="checkbox" required />I agree to receive MOTION marketing emails. Unsubscribe anytime.</label>
          {error && <p role="alert">{error}</p>}
          <button className="bf-button bf-dark" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Notify me'}</button>
          <p className="bf-legal">{activeDrop && <>One free can per customer across the campaign. Website only. </>}<a href="https://motionpouches.com/privacy-policy" target="_blank" rel="noreferrer">Privacy</a> · <a href="https://motionpouches.com/terms-and-conditions" target="_blank" rel="noreferrer">Terms</a></p>
        </form>
      </>}
    </div>
  </section>;
}

function DropCountdown({ deadline, now }: { deadline: number; now: number }) {
  return <span className="bf-countdown"><span>Bonus ends in</span><time dateTime={new Date(deadline).toISOString()}>{remainingTime(deadline, now)}</time><span>4 p.m. Eastern</span></span>;
}

export default function CampaignSite({ page, initialNow, existing, initialFlavor, initialPlan, initialPack, initialSelectionError, children, shopProof, variants }: Props) {
  const [now, setNow] = useState(initialNow);
  const [cartCount, setCartCount] = useState(0);
  const state = campaignState(now);
  const sale = blackFridayActive(now);
  const onceFive = onceSalePerCan(5, 12.99, now);
  const firstFive = subscriptionSalePerCan(5, 7.79, now);
  const link: CampaignLink = useCallback((path, options = {}) => {
    const [pathname, hash] = path.split('#');
    const params = new URLSearchParams({ ...(existing ? { customer: 'existing' } : {}), ...options });
    return pathname + (params.size ? `?${params}` : '') + (hash ? `#${hash}` : '');
  }, [existing]);
  useEffect(() => {
    const sync = () => { try { const n = Number(localStorage.getItem('motion_cart_count')); setCartCount(Number.isSafeInteger(n) && n > 0 ? n : 0); } catch {} };
    sync();
    window.addEventListener('motion:cart-updated', sync);
    window.addEventListener('storage', sync);
    if (new URLSearchParams(window.location.search).get('bag') === 'open') window.dispatchEvent(new Event('motion:cart-open'));
    return () => { window.removeEventListener('motion:cart-updated', sync); window.removeEventListener('storage', sync); };
  }, []);
  useEffect(() => {
    const started = Date.now();
    const interval = setInterval(() => setNow(initialNow + Date.now() - started), 1000);
    return () => clearInterval(interval);
  }, [initialNow]);
  return <div className="black-friday-site">
    <a className="bf-skip-link" href="#main">Skip to content</a>
    <div className="bf-announcement"><span>{state.activeDrop ? 'FLASH DROP IS OPEN' : state.ended ? 'ALWAYS FORWARD. ALWAYS MOTION.' : 'LIMITED TIME CYBER MONDAY SALE!'}</span><span className="bf-announcement-divider">/</span><span>{state.activeDrop ? 'BUY 5+ CANS, GET 1 FREE UNTIL 4 P.M. ET' : sale ? '35% OFF ONE-TIME · 50% OFF YOUR FIRST SUBSCRIPTION BOX' : 'BUILD YOUR MINT AND MANGO MIX'}</span></div>
    <CampaignHeader key={page} page={page} link={link} cartCount={cartCount} activeDrop={Boolean(state.activeDrop)} ended={state.ended} openBag={() => window.dispatchEvent(new Event('motion:cart-open'))} />
    <div id="main">
      {page === 'home' ? <>
        <section className="bf-hero bf-product-hero" aria-labelledby="hero-title">
          <div className="bf-hero-content">
            <div className="bf-hero-title-stage">{state.ended ? <h1 id="hero-title" className="bf-evergreen-headline"><span>ALWAYS</span><span>FORWARD</span></h1> : <HeroHeadline />}</div>
            <div className="bf-hero-bottom">
              <div className="bf-hero-offer">
                {sale ? <nav className="bf-hero-deals" aria-label="Cyber Monday offers">
                  <Link className="bf-hero-deal" href="/shop" aria-label="50% off your first subscription box">
                    <strong>50%</strong>
                    <span>OFF YOUR FIRST<br />SUBSCRIPTION BOX.</span>
                  </Link>
                  <Link className="bf-hero-deal" href="/shop" aria-label="35% off additional one-time pouch orders">
                    <strong>35%</strong>
                    <span>OFF ADDITIONAL<br />ONE-TIME POUCH ORDERS.</span>
                  </Link>
                  <Link className="bf-hero-deal" href="/swag" aria-label="50% off all merch">
                    <strong>50%</strong>
                    <span>OFF ALL<br />MERCH.</span>
                  </Link>
                </nav> : <>
                  <h2 id="christmas-deals-heading" className="bf-christmas-deals-title">CHRISTMAS DEALS</h2>
                  <nav className="bf-hero-deals bf-christmas-deals" aria-labelledby="christmas-deals-heading">
                    <Link className="bf-hero-deal" href={link('/shop', { purchase: 'subscription', pack: '5' })}>
                      <strong>35%</strong>
                      <span>OFF YOUR FIRST<br />SUBSCRIPTION BOX</span>
                    </Link>
                    <Link className="bf-hero-deal" href="/swag">
                      <strong>50%</strong>
                      <span>OFF<br />MERCH</span>
                    </Link>
                  </nav>
                  <p className="bf-christmas-deals-terms">First-box savings are compared with one-time pricing. Subscriptions renew monthly at the member price shown for your selected box until canceled. Skip or cancel anytime.</p>
                </>}
                <Link className="bf-hero-shop-link" href={link('/shop')}>
                  {sale ? 'SHOP CYBER MONDAY' : 'SHOP MOTION'}
                </Link>
              </div>
              {state.activeDrop && <a className="bf-hero-drop-note" href="#drops"><span className="bf-eyebrow"><span className="bf-status-dot" />THE BONUS IS LIVE</span><strong>5 CANS.<br />+1 ON US.</strong><div><DropCountdown deadline={state.activeDrop.end} now={now} /></div></a>}
            </div>
          </div>
          <HeroProducts />
        </section>
        <HomeFacts />
        <section className="bf-offer-section bf-section-pad" id="stock-up" aria-labelledby="offer-heading">
          <div className={offerStyles.visualGroup}>
            <div className={offerStyles.visual}>
              <Image className={offerStyles.portrait} src="/black-friday/campaign/steve-pouch-no-review.png" alt="Steve putting a MOTION pouch in his mouth" width={1254} height={1254} sizes="(max-width: 760px) 81vw, 42vw" />
              <Image className={offerStyles.can} src="/black-friday/campaign/shop-cans/blue-transparent-2026-11-06.png" alt="Blue Raspberry MOTION can" width={1363} height={1154} unoptimized />
            </div>
            <p className={offerStyles.approval}>
              <span className={offerStyles.signHere} aria-hidden="true">×</span>
              <span className={offerStyles.signatureLine}><span className={offerStyles.signature}>SteveWillDoIt</span></span>
              <strong className={offerStyles.approved}>APPROVED</strong>
            </p>
          </div>
          <div className="bf-offer-copy">{existing && <p className="bf-eyebrow">YOUR NEXT ONE-TIME ORDER</p>}<h2 id="offer-heading">STOCK UP.<br /><span>STAY IN MOTION.</span></h2><div className="bf-offer-price">{!existing && <div><span className="bf-price-label">5-CAN ONE-TIME PRICE</span><SlashedPrice amount="$64.95" /></div>}<div><span className="bf-price-label">{existing ? '5-CAN ONE-TIME BOX' : 'YOUR FIRST 5-CAN SUBSCRIPTION BOX'}</span><strong>{`$${((existing ? onceFive : firstFive) * 5).toFixed(2)}`}</strong></div></div><p className="bf-renewal">{existing ? `$${onceFive.toFixed(2)} per can. One payment. No subscription.` : `$${firstFive.toFixed(2)} per can today. Then $44.95 every month ($8.99 per can) until canceled. Skip or cancel anytime.`}</p><Link className="bf-button bf-primary" href={link('/shop')}>Make it your mix </Link><Link className="bf-button bf-secondary" href={existing ? "/shop?purchase=subscription&pack=5" : "/shop?purchase=one-time&pack=5"}>{existing ? sale ? "Start my subscription · 50% off first box" : "Start my subscription" : sale ? "Shop one-time · 35% off" : "Shop one-time"}</Link><p className="bf-small-print">{existing ? 'Your current subscription stays as it is.' : 'The crossed-out amount is the regular one-time price for 5 cans.'} Taxes and shipping calculated at checkout.</p></div>
        </section>
        {state.activeDrop && <section className="bf-drops-section bf-section-pad" id="drops" aria-labelledby="drops-heading"><div className="bf-section-heading"><p className="bf-eyebrow">TODAY’S CYBER MONDAY EXTRA</p><span className="bf-outline-tag">WEBSITE ONLY</span></div><div className="bf-drops-intro"><h2 id="drops-heading">TODAY ONLY.<br />ONE EXTRA CAN.</h2><div><p>Buy 5 or more cans before 4 p.m. Eastern today and get an extra can free. Automatically added. No code needed.</p><p className="bf-drop-audience">New subscriber? Your first-box savings stay.<br />Already subscribed? Place a new one-time order.</p></div></div><div className="bf-drop-list"><article className="bf-drop-row bf-active"><span className="bf-drop-index">LIVE</span><div className="bf-drop-date">{state.activeDrop.date}<span>{state.activeDrop.name}</span></div><div className="bf-drop-time">NOON–4 P.M.<span>EASTERN TIME</span></div><div className="bf-drop-action"><DropCountdown deadline={state.activeDrop.end} now={now} /><Link className="bf-button bf-primary bf-drop-shop" href={link('/shop')}>Shop the drop</Link></div></article></div><p className="bf-drop-terms">One free can per customer across the entire campaign. Qualifying website orders only, while reserved bonus stock lasts. Bonus flavor is selected from available stock. The bonus does not repeat with subscription renewals.</p></section>}
        <HomeContent link={link} />
      </> : page === 'shop' ? <><BoxBuilder key={`${existing}-${initialFlavor ?? "mix"}-${initialPlan}-${initialPack}-${initialSelectionError ?? ''}`} now={now} existing={existing} initialFlavor={initialFlavor} initialPlan={initialPlan} initialPack={initialPack} initialSelectionError={initialSelectionError} variants={variants} />{shopProof}</> : children}
      {(page === 'home' || (page === 'shop' && state.activeDrop)) && <section className="bf-faq-section bf-section-pad" id="questions"><div><p className="bf-eyebrow">GOOD TO KNOW</p><h2>THE DETAILS.</h2></div><div className="bf-faq-list">
        {state.activeDrop && <><details><summary>How do I get the free can?<span>+</span></summary><p>Buy at least 5 paid cans on the MOTION website during today’s drop, from noon to 4 p.m. Eastern. An extra can from available reserved stock is automatically added. One free can per customer across the campaign, while supplies last. The extra can is not part of recurring deliveries.</p></details>
        <details><summary>I’m already a subscriber. Can I get it?<span>+</span></summary><p>Yes. Place a new one-time order of 5+ cans during today’s drop. Your existing subscription is unchanged. The first-box discount is for new subscriptions; the free-can bonus is available to new and existing customers who have not already received it.</p><Link className="bf-text-link" href={link('/shop', { customer: 'existing' })}>Build a one-time box </Link></details></>}
        <details><summary>Can I skip or cancel my subscription?<span>+</span></summary><p>Yes. Subscriptions renew monthly at the member price shown in your box summary until canceled. You can skip or cancel anytime through your subscription account. The first-box price applies only to the first delivery.</p></details>
        {state.activeDrop && <details><summary>Does this apply on Amazon or TikTok Shop?<span>+</span></summary><p>The free-can bonus is exclusive to the MOTION website. Any marketplace promotions are separate and subject to that platform’s terms.</p></details>}
      </div></section>}
      {!state.ended && <Newsletter existing={existing} activeDrop={state.activeDrop} />}
    </div>
    <footer className="bf-footer bf-section-pad"><div className="bf-footer-top"><Link href={link('/')} aria-label="MOTION homepage"><Logo /></Link><p>ALWAYS FORWARD.</p><Link href={link('/shop', { customer: existing ? 'new' : 'existing' })}>{existing ? 'New to MOTION? Shop subscriptions' : 'Already a subscriber? Shop one-time'} </Link></div><div className="bf-footer-bottom"><span>© 2026 MOTION. ALL RIGHTS RESERVED.</span><a href="https://motionpouches.com/privacy-policy" target="_blank" rel="noreferrer">Privacy policy</a><a href="https://motionpouches.com/terms-and-conditions" target="_blank" rel="noreferrer">Terms</a><a href="https://motionpouches.com/support" target="_blank" rel="noreferrer">Get in touch</a><Link href="/affiliates">Become an affiliate</Link><Link href="/partners">Affiliate dashboard</Link><CookieSettingsButton /><span>Contains caffeine. Adults 18+.</span></div></footer>
  </div>;
}

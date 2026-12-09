'use client'

import { SUBSCRIPTION_ENTRIES_PER_DOLLAR } from "@/lib/campaign";
import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'
import Image from 'next/image'
import MotionLogo from './MotionLogo'
import Link from 'next/link'
import { useCampaign } from './CampaignClock'
import { ALIA_POPUP_READY } from '@/lib/alia-popup'
import { canAutoShowWelcomeOffer, SHOP_GOALS, shopGoalHref, WELCOME_OFFER_OPEN, WELCOME_OFFER_SEEN } from '@/lib/welcome-offer'
import s from './WelcomeOffer.module.css'

export function WelcomeOfferButton() {
  return <button type="button" className="mc-updates-button" aria-haspopup="dialog"
    onClick={() => window.dispatchEvent(new Event(WELCOME_OFFER_OPEN))}>View current offers</button>
}

export default function WelcomeOffer() {
  const pathname = usePathname()
  const dialog = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLElement | null>(null)
  const previousOverflow = useRef('')
  const shown = useRef(false)
  const { live } = useCampaign(0)

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    let timer: ReturnType<typeof setTimeout> | undefined
    let locked = false

    const restore = () => {
      if (!locked) return
      locked = false
      document.body.style.overflow = previousOverflow.current
      if (trigger.current?.isConnected) trigger.current.focus({ preventScroll: true })
    }
    const markSeen = () => {
      shown.current = true
      try { sessionStorage.setItem(WELCOME_OFFER_SEEN, '1') } catch { /* retain in-memory dismissal */ }
    }
    const hasSeen = () => {
      try { return shown.current || sessionStorage.getItem(WELCOME_OFFER_SEEN) === '1' }
      catch { return shown.current }
    }
    const open = () => {
      if (document.querySelector('dialog[open], [role="dialog"][aria-modal="true"], [data-motion-alia-open]')) return
      clearTimeout(timer)
      trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
      previousOverflow.current = document.body.style.overflow
      element.showModal()
      document.body.style.overflow = 'hidden'
      locked = true
      markSeen()
    }
    const tryAutoOpen = () => {
      if (hasSeen()) return
      // Let visitors make their cookie choice without another overlay covering it.
      if (document.hidden || document.querySelector('[data-cookie-banner]')) {
        timer = setTimeout(tryAutoOpen, 1000)
        return
      }
      // If they already opened shopping/help, don't interrupt when they close it.
      if (document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]')) {
        markSeen()
        return
      }
      open()
    }
    if (!ALIA_POPUP_READY && canAutoShowWelcomeOffer(pathname) && !hasSeen()) timer = setTimeout(tryAutoOpen, 5000)
    element.addEventListener('close', restore)
    window.addEventListener(WELCOME_OFFER_OPEN, open)
    return () => {
      clearTimeout(timer)
      window.removeEventListener(WELCOME_OFFER_OPEN, open)
      element.removeEventListener('close', restore)
      if (element.open) element.close()
      restore()
    }
  }, [pathname])

  const close = () => dialog.current?.close()

  return <dialog ref={dialog} className={s.dialog} aria-labelledby="first-box-title"
    onClick={event => { if (event.target === event.currentTarget) close() }}>
    <div className={s.shell}>
      <button className={s.close} type="button" onClick={close} aria-label="Close first-box offer">×</button>
      <div className={s.copy}>
        <MotionLogo className={s.logo} />
        <h2 id="first-box-title">50% off your<br />first box</h2>
        <p className={s.offerNote}>Your first subscription box. Savings applied automatically.</p>
        {live && <p className={s.giveaway}>Plus <strong>{SUBSCRIPTION_ENTRIES_PER_DOLLAR} Urus entries per $1</strong> of eligible subscription spend.</p>}
        <p className={s.question} id="first-box-question">What are you looking for?</p>
        <nav className={s.choices} aria-labelledby="first-box-question">
          {SHOP_GOALS.map(goal => <Link key={goal.id} href={shopGoalHref(goal.id)} onClick={close} prefetch={false}>{goal.label}</Link>)}
        </nav>
        <button type="button" className={s.dismiss} onClick={close}>No thanks, I’ll keep exploring</button>
        <p className={s.fine}>Savings apply automatically. Monthly renewal price shown before checkout.
          {live && <> No purchase necessary to enter. <Link href="/win/rules" onClick={close}>Official rules</Link>.</>}
        </p>
      </div>
      <div className={s.visual} aria-hidden="true">
        {live ? <>
          <Image className={s.car} src="/campaign/urus-cutout.webp" alt="" width={1600} height={900} sizes="(max-width: 760px) 80vw, 52vw" />
          <Image className={s.can} src="/bluerasp-pouch-v3.png" alt="" width={480} height={480} sizes="(max-width: 760px) 20vw, 14vw" />
        </> : <Image className={s.product} src="/bluerasp-pouch-v3.png" alt="" width={480} height={480} sizes="(max-width: 760px) 60vw, 42vw" />}
      </div>
    </div>
  </dialog>
}

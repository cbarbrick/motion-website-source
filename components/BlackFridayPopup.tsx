'use client'

import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'
import Link from 'next/link'
import MotionLogo from './MotionLogo'
import { WELCOME_OFFER_OPEN } from '@/lib/welcome-offer'
import styles from './BlackFridayPopup.module.css'

const SEEN = 'motion-black-friday-2026-offers-seen'
const END = Date.parse('2026-12-01T00:00:00-05:00')
const BLOCKED = /^\/(?:checkout|checkouts|cart|account|support|partners|partners-hq|privacy-policy|terms)/

export default function BlackFridayPopup() {
  const pathname = usePathname()
  const dialog = useRef<HTMLDialogElement>(null)
  const seen = useRef(false)

  useEffect(() => {
    const element = dialog.current
    if (!element || BLOCKED.test(pathname) || Date.now() >= END) return
    let timer: ReturnType<typeof setTimeout>
    let focus: HTMLElement | null = null
    let overflow = ''
    let locked = false
    const introWaitStarted = performance.now()
    const heroIsEntering = () => {
      const hero = document.querySelector('[data-hero-entrance]')
      if (!hero || hero.getAttribute('data-phase') === 'settled') return false
      if (hero.closest('[data-static-only="true"]')) return false
      // Let the entrance finish; a failed or stalled enhancement must not block offers.
      return performance.now() - introWaitStarted < 12000
    }
    const dismissed = () => {
      seen.current = true
      try { sessionStorage.setItem(SEEN, '1') } catch { /* in-memory fallback */ }
      if (locked) {
        document.body.style.overflow = overflow
        locked = false
        if (focus?.isConnected) focus.focus({ preventScroll: true })
      }
    }
    const otherDialog = () => Boolean(document.querySelector('dialog[open], [role="dialog"][aria-modal="true"], [popover]:popover-open, [data-motion-alia-open], [data-cookie-banner]'))
    const open = () => {
      if (document.hidden || otherDialog()) return false
      focus = document.activeElement instanceof HTMLElement ? document.activeElement : null
      overflow = document.body.style.overflow
      element.showModal()
      document.body.style.overflow = 'hidden'
      locked = true
      seen.current = true
      try { sessionStorage.setItem(SEEN, '1') } catch { /* in-memory fallback */ }
      return true
    }
    const tryOpen = () => {
      if (heroIsEntering() || !open()) timer = setTimeout(tryOpen, 750)
    }
    let stored = false
    try { stored = sessionStorage.getItem(SEEN) === '1' } catch { /* in-memory fallback */ }
    if (!['/shop', '/brendan-allen'].includes(pathname) && !seen.current && !stored) timer = setTimeout(tryOpen, 1500)
    const manualOpen = () => { clearTimeout(timer); open() }
    element.addEventListener('close', dismissed)
    window.addEventListener(WELCOME_OFFER_OPEN, manualOpen)
    return () => {
      clearTimeout(timer)
      window.removeEventListener(WELCOME_OFFER_OPEN, manualOpen)
      element.removeEventListener('close', dismissed)
      if (element.open) { element.close(); dismissed() }
    }
  }, [pathname])

  const close = () => dialog.current?.close()
  return <dialog ref={dialog} className={styles.dialog} aria-labelledby="bf-popup-title" onCancel={event => { event.preventDefault(); close() }}
    onClick={event => { if (event.target === event.currentTarget) close() }}>
    <div className={styles.shell}>
      <button type="button" className={styles.close} aria-label="Close Cyber Monday offers" onClick={close} autoFocus>×</button>
      <MotionLogo className={styles.logo} />
      <div className={styles.cans} aria-hidden="true">
        <img className={styles.mint} src="/black-friday/campaign/shop-cans/mint-transparent-2026-11-06.png" alt="" width={1363} height={1154} />
        <img className={styles.mango} src="/black-friday/campaign/shop-cans/mango-transparent-2026-11-06.png" alt="" width={1363} height={1154} />
      </div>
      <div className={styles.copy}>
        <p className={styles.eyebrow}>YOUR MIX. YOUR MOTION.</p>
        <h2 id="bf-popup-title">CYBER MONDAY<br />{' '}IS HERE</h2>
        <div className={styles.once}>
          <p><strong>35% OFF</strong><span>ONE-TIME ORDERS</span></p>
          <Link href="/shop?customer=existing" onClick={close}>Shop one-time</Link>
        </div>
        <div className={styles.subscription}>
          <p><strong>50% OFF</strong><span>YOUR FIRST SUBSCRIPTION BOX</span></p>
          <small>Savings apply automatically. Five cans renew at <b>$44.95/month</b> until canceled. Skip or cancel anytime.</small>
          <Link href="/shop?customer=new" onClick={close}>Start my subscription</Link>
        </div>
        <p className={styles.fine}>Mint and Mango in stock. Pouch offers apply separately. Shipping and taxes calculated at checkout.</p>
      </div>
    </div>
  </dialog>
}

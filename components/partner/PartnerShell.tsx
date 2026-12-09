'use client'
import { useEffect, useRef, useState } from 'react'
import { useRailPreference } from '@/components/useBrowserState'
import MotionLogo from '@/components/MotionLogo'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import Icon, { type IconName } from './icons'
import PartnerInstall from './PartnerInstall'
import { showToast } from '@/components/Toast'

const NAV: { href: string; label: string; icon: IconName }[] = [
  { href: '/partners', label: 'Home', icon: 'home' },
  { href: '/partners/blueprint', label: 'Blueprint', icon: 'blueprint' },
  { href: '/partners/shop', label: 'Partner shop', icon: 'shop' },
  { href: '/partners/links', label: 'Links and code', icon: 'links' },
  { href: '/partners/sales', label: 'Sales', icon: 'sales' },
  { href: '/partners/team', label: 'My team', icon: 'team' },
  { href: '/partners/payouts', label: 'Payouts', icon: 'payouts' },
  { href: '/partners/resources', label: 'Resources', icon: 'resources' },
  { href: '/partners/settings', label: 'Settings', icon: 'settings' },
]

interface Props {
  contractProgram?: boolean
  importedProgram?: boolean
  name: string
  code: string
  tierLabel: string
  rate: number
  link: string // the partner's referral link
  children: React.ReactNode
}

// App frame for the partner portal ("share first" layout).
// Desktop: a slim icon rail; the hamburger expands it into a labelled sidebar.
// Mobile: top bar + bottom tab bar with a centre Share button; "More" opens the full menu.
export default function PartnerShell({ contractProgram = false, importedProgram = false, name, code, tierLabel, rate, link, children }: Props) {
  const limitedProgram = contractProgram || importedProgram
  const nav = limitedProgram ? [
    ...NAV.filter(n => !['/partners/blueprint', '/partners/shop', '/partners/team'].includes(n.href)),
    ...(contractProgram ? [{ href: '/partners/agreement', label: 'Your agreement', icon: 'resources' as const }] : []),
  ] : NAV
  const pathname = usePathname()
  const [railOpen, toggleRail] = useRailPreference('motion_partner_rail', false)
  const [drawerPath, setDrawerPath] = useState<string | null>(null)
  const drawer = drawerPath === pathname
  const drawerRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!drawer) return
    const previous = document.activeElement as HTMLElement | null
    drawerRef.current?.querySelector<HTMLButtonElement>('.pp-drawer-sheet button')?.focus()
    return () => { if (previous?.isConnected) previous.focus() }
  }, [drawer])
  const menuKey = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') { event.preventDefault(); setDrawerPath(null); return }
    if (event.key !== 'Tab') return
    const items = Array.from(drawerRef.current?.querySelectorAll<HTMLElement>('.pp-drawer-sheet a, .pp-drawer-sheet button') ?? [])
    const first = items[0], last = items[items.length - 1]
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
  }


  useEffect(() => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/partners/sw.js', { scope: '/partners/' }).catch(() => {})
  }, [])
  const isActive = (href: string) => (href === '/partners' ? pathname === href : pathname.startsWith(href))

  const share = async () => {
    const data = { title: 'MOTION', text: limitedProgram ? 'Shop MOTION with my affiliate link' : `Use my code ${code} at MOTION`, url: link }
    try {
      if (navigator.share) await navigator.share(data)
      else {
        await navigator.clipboard.writeText(link)
        showToast('Link copied')
      }
    } catch { /* share sheet dismissed */ }
  }
  const signOut = async () => {
    try { await fetch('/api/affiliate/logout', { method: 'POST' }) } finally { window.location.href = '/partners/login' }
  }

  return (
    <div className={`pp${railOpen ? ' rail-open' : ''}`}>
      <aside className="pp-rail">
        <button type="button" className="pp-burger" onClick={toggleRail} aria-label={railOpen ? 'Collapse menu' : 'Expand menu'} aria-expanded={railOpen}>
          <Icon name="menu" size={20} />
        </button>
        <nav aria-label="Partner portal">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className={isActive(n.href) ? 'active' : undefined} aria-label={n.label} title={n.label} aria-current={isActive(n.href) ? 'page' : undefined}>
              <Icon name={n.icon} size={21} /><span>{n.label}</span>
            </Link>
          ))}
        </nav>
        <button type="button" className="pp-rail-out" onClick={signOut} aria-label="Sign out" title="Sign out">
          <Icon name={limitedProgram ? "close" : "signout"} size={21} /><span>Sign out</span>
        </button>
      </aside>

      <div className="pp-body">
        <header className="pp-top">
          <Link href="/partners" aria-label="MOTION Partner home"><MotionLogo width={102} priority /></Link>
          <div className="pp-top-right">
            <span className="pp-chip">{contractProgram ? 'Contract' : importedProgram ? tierLabel : `${tierLabel} tier`} / {rate}%</span>
            <span className="pp-name">{name}</span>
          </div>
        </header>
        <PartnerInstall />
        <div className="pp-main">{children}</div>
      </div>

      {<nav className="pp-tabs" aria-label="Partner portal">
        <Link href="/partners" className={isActive('/partners') ? 'active' : undefined}><Icon name="home" /><span>Home</span></Link>
        <Link href="/partners/sales" className={isActive('/partners/sales') ? 'active' : undefined}><Icon name="sales" /><span>Sales</span></Link>
        <div className="pp-fab-slot">
          <button type="button" className="pp-fab" onClick={share} aria-label="Share my link"><Icon name="links" size={24} stroke={2.4} /></button>
        </div>
        <Link href={limitedProgram ? "/partners/payouts" : "/partners/shop"} className={isActive(limitedProgram ? '/partners/payouts' : '/partners/shop') ? 'active' : undefined}><Icon name={limitedProgram ? "payouts" : "shop"} /><span>{limitedProgram ? "Payouts" : "Shop"}</span></Link>
        <button type="button" className={drawer ? 'active' : undefined} onClick={() => setDrawerPath(pathname)} aria-haspopup="dialog" aria-expanded={drawer}><Icon name="menu" /><span>More</span></button>
      </nav>}

      {drawer && (
        <div ref={drawerRef} onKeyDown={menuKey} className="pp-drawer" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" className="pp-drawer-scrim" aria-label="Close menu" onClick={() => setDrawerPath(null)} />
          <div className="pp-drawer-sheet">
            <div className="pp-drawer-head">
              <div><b>{name}</b><span>Code {code}</span></div>
              <button type="button" className="pp-burger" onClick={() => setDrawerPath(null)} aria-label="Close menu"><Icon name="close" size={20} /></button>
            </div>
            {nav.map((n) => (
              <Link key={n.href} href={n.href} onClick={() => setDrawerPath(null)} className={isActive(n.href) ? 'active' : undefined}>
                <Icon name={n.icon} size={20} /><span>{n.label}</span>
              </Link>
            ))}
            <button type="button" className="pp-drawer-out" onClick={signOut}><Icon name={limitedProgram ? "close" : "signout"} size={20} /><span>Sign out</span></button>
          </div>
        </div>
      )}
    </div>
  )
}

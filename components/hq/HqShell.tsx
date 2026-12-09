'use client'
import { useState } from 'react'
import { useRailPreference } from '@/components/useBrowserState'
import MotionLogo from '@/components/MotionLogo'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import Icon, { type IconName } from '@/components/partner/icons'

const NAV: { href: string; label: string; icon: IconName; adminOnly?: boolean }[] = [
  { href: '/partners-hq', label: 'Overview', icon: 'home' },
  { href: '/partners-hq/applications', label: 'Applications', icon: 'inbox' },
  { href: '/partners-hq/partners', label: 'Partners', icon: 'team' },
  { href: '/partners-hq/network', label: 'Network', icon: 'tree' },
  { href: '/partners-hq/payouts', label: 'Payouts', icon: 'payouts', adminOnly: true },
  { href: '/partners-hq/ledger', label: 'Sales ledger', icon: 'sales' },
  { href: '/partners-hq/flags', label: 'Fraud flags', icon: 'flag', adminOnly: true },
  { href: '/partners-hq/reports', label: 'Reports', icon: 'report' },
  { href: '/partners-hq/content', label: 'Content', icon: 'pencil', adminOnly: true },
  { href: '/partners-hq/settings', label: 'Settings', icon: 'settings', adminOnly: true },
  { href: '/partners-hq/access', label: 'Access', icon: 'key', adminOnly: true },
  { href: '/partners-hq/activity', label: 'Activity log', icon: 'clock', adminOnly: true },
]

interface Props { email: string; role: 'admin' | 'manager'; badges: Record<string, number>; children: React.ReactNode }

// Admin-panel frame. Same rail as the partner app (expanded by default — admins work at a desk);
// on a phone the hamburger opens the menu as a sheet.
export default function HqShell({ email, role, badges, children }: Props) {
  const pathname = usePathname()
  const params = useSearchParams()
  const [railOpen, toggleRail] = useRailPreference('motion_hq_rail', true)
  const [drawerPath, setDrawerPath] = useState<string | null>(null)
  const drawer = drawerPath === pathname
  const nav = NAV.filter((n) => role === 'admin' || !n.adminOnly)

  const isActive = (href: string) => (href === '/partners-hq' ? pathname === href : pathname.startsWith(href))
  const signOut = async () => {
    try { await fetch('/api/hq/logout', { method: 'POST' }) } finally { window.location.href = '/partners-hq/login' }
  }
  const ok = params.get('ok'), err = params.get('err')

  const links = (close?: boolean) => nav.map((n) => (
    <Link key={n.href} href={n.href} onClick={() => setDrawerPath(null)} className={isActive(n.href) ? 'active' : undefined} title={n.label} aria-current={isActive(n.href) ? 'page' : undefined}>
      <Icon name={n.icon} size={close ? 20 : 21} /><span>{n.label}</span>
      {badges[n.href] > 0 && <em className="hq-count">{badges[n.href]}</em>}
    </Link>
  ))

  return (
    <div className={`pp hq${railOpen ? ' rail-open' : ''}`}>
      <aside className="pp-rail">
        <button type="button" className="pp-burger" onClick={toggleRail} aria-label={railOpen ? 'Collapse menu' : 'Expand menu'} aria-expanded={railOpen}><Icon name="menu" size={20} /></button>
        <nav aria-label="Partner HQ">{links()}</nav>
        <button type="button" className="pp-rail-out" onClick={signOut} title="Sign out"><Icon name="signout" size={21} /><span>Sign out</span></button>
      </aside>

      <div className="pp-body">
        <header className="pp-top">
          <div className="hq-brand">
            <button type="button" className="pp-burger hq-mburger" onClick={() => setDrawerPath(pathname)} aria-label="Open menu"><Icon name="menu" size={20} /></button>
            <Link href="/partners-hq" aria-label="Partner HQ home"><MotionLogo width={102} priority /></Link>
            <span className="pp-kicker">Partner HQ</span>
          </div>
          <div className="pp-top-right">
            <span className="pp-chip">{role === 'admin' ? 'Admin' : 'Manager'}</span>
            <span className="pp-name">{email}</span>
          </div>
        </header>
        {ok && <div className="hq-flash ok" role="status">{ok}</div>}
        {err && <div className="hq-flash err" role="alert">{err}</div>}
        <div className="pp-main">{children}</div>
      </div>

      {drawer && (
        <div className="pp-drawer" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" className="pp-drawer-scrim" aria-label="Close menu" onClick={() => setDrawerPath(null)} />
          <div className="pp-drawer-sheet">
            <div className="pp-drawer-head">
              <div><b>Partner HQ</b><span>{email}</span></div>
              <button type="button" className="pp-burger" onClick={() => setDrawerPath(null)} aria-label="Close menu"><Icon name="close" size={20} /></button>
            </div>
            {links(true)}
            <button type="button" className="pp-drawer-out" onClick={signOut}><Icon name="signout" size={20} /><span>Sign out</span></button>
          </div>
        </div>
      )}
    </div>
  )
}

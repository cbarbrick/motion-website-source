'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import { Logo } from './Brand';
import type { CampaignLink } from './CampaignSite';
import styles from './CampaignHeader.module.css';

type NavigationItem = { label: string; path: string; description?: string; local?: boolean };
const groups = [
  { id: 'shop', label: 'Shop', items: [
    { label: 'Shop MOTION', path: '/shop', description: 'Build your box. Find your flavor.', local: true },
    { label: 'MOTION MAFIA Box', path: '/motion-mafia', description: 'The limited-edition Mafia box.' },
    { label: 'MOTION swag', path: '/swag' },
    { label: 'Performance capsules', path: '/capsules' },
  ] },
  { id: 'community', label: 'Community', items: [
    { label: 'Meet our athletes', path: '/athletes', description: 'The people behind Team MOTION.', local: true },
    { label: 'Become an affiliate', path: '/affiliates' },
    { label: 'Affiliate dashboard', path: '/partners' },
  ] },
  { id: 'discover', label: 'Good to know', items: [
    { label: 'FAQ & contact', path: '/faq', description: 'Quick answers. Real support.' },
    { label: 'Find MOTION near you', path: '/stores' },
    { label: 'Wholesale', path: '/wholesale' },
    { label: 'Customer support', path: '/support' },
  ] },
] satisfies { id: string; label: string; items: NavigationItem[] }[];
const currentSite = '';

function MenuLink({ item, link, close, current }: { item: NavigationItem; link: CampaignLink; close: () => void; current?: boolean }) {
  const content = <><span>{item.label}</span>{item.description && <small>{item.description}</small>}</>;
  return item.local
    ? <Link href={link(item.path)} aria-current={current ? 'page' : undefined} onClick={close}>{content}</Link>
    : <a href={`${currentSite}${item.path}`} onClick={close}>{content}</a>;
}

type Props = {
  page: 'home' | 'shop' | 'athletes';
  link: CampaignLink;
  cartCount: number;
  activeDrop: boolean;
  ended: boolean;
  openBag: () => void;
};

export default function CampaignHeader({ page, link, cartCount, activeDrop, ended, openBag }: Props) {
  const [group, setGroup] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const header = useRef<HTMLElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const id = useId();
  const closeMenus = () => { setGroup(null); setMobileOpen(false); };

  useEffect(() => {
    if (!group && !mobileOpen) return;
    const dismiss = (event: PointerEvent) => {
      if (!header.current?.contains(event.target as Node)) { setGroup(null); setMobileOpen(false); }
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [group, mobileOpen]);

  useEffect(() => {
    const desktop = matchMedia('(min-width: 761px)');
    const reset = () => { setGroup(null); setMobileOpen(false); };
    desktop.addEventListener('change', reset);
    return () => desktop.removeEventListener('change', reset);
  }, []);

  return <header ref={header} className={styles.header}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) closeMenus(); }}
    onKeyDown={event => {
      if (event.key !== 'Escape' || (!group && !mobileOpen)) return;
      event.preventDefault();
      const trigger = header.current?.querySelector<HTMLButtonElement>('button[aria-expanded="true"]');
      closeMenus();
      (trigger ?? menuButton.current)?.focus();
    }}>
    <div className={styles.bar}>
      <Link className={styles.logo} href={link('/')} aria-label="MOTION homepage" onClick={closeMenus}><Logo /></Link>
      <nav className={styles.desktop} aria-label="Main navigation">
        <a className={styles.topLink} href={`${currentSite}/science`} onClick={closeMenus}>What’s inside</a>
        {groups.map(section => <div key={section.id} className={styles.dropdown}
          onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setGroup(value => value === section.id ? null : value); }}>
          <button type="button" className={styles.topLink} aria-expanded={group === section.id} aria-controls={`${id}-${section.id}`}
            data-active={(section.id === 'shop' && page === 'shop') || (section.id === 'community' && page === 'athletes') || undefined}
            onClick={() => setGroup(value => value === section.id ? null : section.id)}>{section.label}</button>
          {group === section.id && <div className={styles.panel} id={`${id}-${section.id}`}>
            {section.items.map(item => <MenuLink key={item.path} item={item} link={link} close={closeMenus} current={item.path === `/${page}`} />)}
            {section.id === 'shop' && activeDrop && <Link href={link('/#drops')} onClick={closeMenus}>Today’s drop</Link>}
          </div>}
        </div>)}
      </nav>
      <div className={styles.actions}>
        {!ended && <a className={styles.updates} href="#updates" onClick={closeMenus}>Get updates</a>}
        <a className={styles.iconButton} href={`${currentSite}/account`} aria-label="Manage your subscription" title="My account & subscriptions" onClick={closeMenus}>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><circle cx="12" cy="8" r="4" /><path d="M4 21v-2a8 8 0 0 1 16 0v2" /></svg>
        </a>
        <button type="button" className={styles.iconButton} aria-label={`Open bag, ${cartCount} items`} onClick={() => { closeMenus(); openBag(); }}>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M5 7h14l1 14H4L5 7Zm3 1V6a4 4 0 0 1 8 0v2" /></svg><span>{cartCount}</span>
        </button>
        <button ref={menuButton} type="button" className={`${styles.iconButton} ${styles.menuButton}`} aria-label={mobileOpen ? 'Close menu' : 'Open menu'} aria-expanded={mobileOpen} aria-controls={`${id}-mobile`}
          onClick={() => { setGroup(null); setMobileOpen(value => !value); }}>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d={mobileOpen ? 'm5 5 14 14M5 19 19 5' : 'M3 8h18M3 16h18'} /></svg>
        </button>
      </div>
    </div>
    {mobileOpen && <nav className={styles.mobile} id={`${id}-mobile`} aria-label="Mobile navigation">
      <div className={styles.mobilePrimary}>
        <Link href={link('/shop')} aria-current={page === 'shop' ? 'page' : undefined} onClick={closeMenus}>Shop MOTION</Link>
        <a href={`${currentSite}/science`} onClick={closeMenus}>What’s inside</a>
        <a href={`${currentSite}/account`} onClick={closeMenus}>Manage subscription</a>
        {activeDrop && <Link href={link('/#drops')} onClick={closeMenus}>Today’s drop</Link>}
      </div>
      {groups.map(section => <div className={styles.mobileGroup} key={section.id}>
        <p>{section.label}</p>
        {section.items.filter(item => item.path !== '/shop').map(item => <MenuLink key={item.path} item={item} link={link} close={closeMenus} current={item.path === `/${page}`} />)}
      </div>)}
      {!ended && <a className={styles.mobileUpdates} href="#updates" onClick={closeMenus}>Get Cyber Monday updates</a>}
    </nav>}
  </header>;
}

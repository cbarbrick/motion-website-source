"use client";
import { readCartCount } from "@/lib/cart-session";
import MotionLogo from "./MotionLogo";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CustomerHelpButton } from "./CustomerHelp";
import ShopLink from "./ShopLink";
import NavDropdown from "./NavDropdown";
const links = [
  { label: "what’s inside", href: "/science" },
];
const shopLinks = [
  { label: "Shop MOTION", href: "/shop", description: "Build your box. Find your flavor." },
  { label: "MOTION MAFIA Box", href: "/motion-mafia", description: "The limited-edition Mafia box." },
  { label: "MOTION swag", href: "/swag" },
  { label: "Performance capsules", href: "/capsules" },
];
const communityLinks = [
  { label: "Meet our athletes", href: "/athletes", description: "The people behind Team MOTION." },
  { label: "Become an affiliate", href: "/affiliates" },
  { label: "Affiliate dashboard", href: "/partners" },
];
const discoverLinks = [
  { label: "FAQ & contact", href: "/faq", description: "Quick answers. Real support." },
  { label: "Find MOTION near you", href: "/stores" },
  { label: "Wholesale", href: "/wholesale" },
  { label: "Customer support", href: "/support" },
];
export default function Header() {
  const path = usePathname();
  // A fragment on the shop preserves its selected flavors, quantities, and plan.
  const merchPage = path === "/swag" || path.startsWith("/swag/");
  const shopHref = path === "/shop" ? "#choose-flavors"
    : path.startsWith("/swag/") ? "#buy-merch" : merchPage ? "/swag" : "/shop#choose-flavors";
  const [menuPath, setMenuPath] = useState<string | null>(null);
  const open = menuPath === path;
  const menuButton = useRef<HTMLButtonElement>(null);
  const [count, setCount] = useState(0);
  useEffect(() => {
    const update = () => {
      try {
        setCount(readCartCount());
      } catch {
        /* storage unavailable */
      }
    };
    update();
    window.addEventListener("motion:cart-updated", update);
    return () => window.removeEventListener("motion:cart-updated", update);
  }, [path]);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setMenuPath(null);
        menuButton.current?.focus();
      }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [open]);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1201px)");
    const closeOnDesktop = () => {
      if (desktop.matches) setMenuPath(null);
    };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);
  return (
    <header className="mc-header">
      <div className="mc-nav">
        <Link className="mc-logo" href="/" aria-label="MOTION home">
          <MotionLogo priority />
        </Link>
        <nav className="mc-links" aria-label="Main navigation">
          {links.map((link) => (
            <a
              key={link.href}
              href={link.href}
              aria-current={path === link.href ? "page" : undefined}
            >
              {link.label}
            </a>
          ))}
          <NavDropdown key={`shop-${path}`} label="shop" links={shopLinks} path={path} />
          <NavDropdown key={`community-${path}`} label="community" links={communityLinks} path={path} />
          <NavDropdown key={`discover-${path}`} label="good to know" links={discoverLinks} path={path} />
        </nav>
        <div className="mc-nav-actions">
          <Link className="mc-account-button" href="/account" aria-label="Manage your subscription" title="My account & subscriptions">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
              <circle cx="12" cy="8" r="4" />
              <path d="M4 21v-2a8 8 0 0 1 16 0v2" />
            </svg>
          </Link>
          <button
            type="button"
            className="mc-cart-button"
            aria-label={`Open cart (${count} items)`}
            onClick={() => window.dispatchEvent(new Event("motion:cart-open"))}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
            >
              <path d="M5 7h14l1 14H4L5 7Z" />
              <path d="M8 8V6a4 4 0 0 1 8 0v2" />
            </svg>
            <span>{count}</span>
          </button>
          {path === "/shop" || merchPage ? <a className="mc-nav-shop" href={shopHref}>{merchPage ? "shop merch" : "shop motion"}</a>
            : path !== "/" && <ShopLink className="mc-nav-shop">get some motion</ShopLink>}
          <button
            ref={menuButton}
            type="button"
            className="mc-menu-button"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="mc-mobile-navigation"
            onClick={() => setMenuPath(open ? null : path)}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
            >
              <path d={open ? "m5 5 14 14M5 19 19 5" : "M3 8h18M3 16h18"} />
            </svg>
          </button>
        </div>
      </div>
      {open && (
        <nav
          id="mc-mobile-navigation"
          className="mc-mobile-menu"
          aria-label="Mobile navigation"
        >
          {[
            { label: "shop motion", href: shopHref },
            ...links,
            { label: "manage subscription", href: "/account" },
          ].map((link) => (
            <a
              key={link.href}
              href={link.href}
              aria-current={path === link.href.split("#")[0] || (link.href === shopHref && path === "/shop") ? "page" : undefined}
              onClick={() => setMenuPath(null)}
            >
              {link.label}
            </a>
          ))}
          {[{ title: "Shop", items: shopLinks.slice(1) }, { title: "Community", items: communityLinks }, { title: "Good to know", items: discoverLinks }].map(group => <div className="mc-mobile-group" key={group.title}>
            <p>{group.title}</p>
            {group.items.map(link => <Link href={link.href} key={link.href} aria-current={path === link.href ? "page" : undefined} onClick={() => setMenuPath(null)}>{link.label}</Link>)}
          </div>)}
          <CustomerHelpButton mode="entries" onOpen={() => setMenuPath(null)} />
          <CustomerHelpButton mode="support" onOpen={() => setMenuPath(null)} />
        </nav>
      )}
    </header>
  );
}

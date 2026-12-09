"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import s from "./NavDropdown.module.css";

type NavigationLink = { label: string; href: string; description?: string };

export default function NavDropdown({ label, links, path }: { label: string; links: NavigationLink[]; path: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const active = links.some(link => link.href === path);

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);

  return <div ref={root} className={s.root}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
    onKeyDown={event => {
      if (event.key === "Escape" && open) {
        event.preventDefault();
        setOpen(false);
        trigger.current?.focus();
      }
    }}>
    <button ref={trigger} type="button" className={s.trigger} aria-expanded={open} aria-controls={id} data-active={active || undefined} onClick={() => setOpen(value => !value)}>
      {label}
    </button>
    {open && <div id={id} className={s.panel}>
      {links.map(link => <Link key={link.href} href={link.href} aria-current={path === link.href ? "page" : undefined} onClick={() => setOpen(false)}>
        <span>{link.label}</span>
        {link.description && <small>{link.description}</small>}
      </Link>)}
    </div>}
  </div>;
}

"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type Mode = "entries" | "support";
const EntryLookup = dynamic(() => import("./EntryLookup"), { loading: () => <p role="status">Loading entry lookup…</p> });
const SupportAssistant = dynamic(() => import("./SupportAssistant"), { loading: () => <p role="status">Loading customer support…</p> });

export function CustomerHelpButton({ mode, className = "", onOpen }: {
  mode: Mode; className?: string; onOpen?: () => void;
}) {
  return <button type="button" className={`mh-trigger ${className}`} aria-haspopup="dialog" onClick={() => {
    onOpen?.();
    window.dispatchEvent(new CustomEvent("motion:help-open", { detail: mode }));
  }}>
    {mode === "entries" ? "Check entries" : "Customer support"}
  </button>;
}

export default function CustomerHelp() {
  const path = usePathname();
  const [heroVisible, setHeroVisible] = useState(true);
  const dialog = useRef<HTMLDialogElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const previousOverflow = useRef("");
  const [mode, setMode] = useState<Mode>("support");
  const [isOpen, setOpen] = useState(false);

  useEffect(() => {
    const surfaces = document.querySelectorAll(".me-hero, .me-hero-utilities");
    if (!surfaces.length) return;
    const visible = new Map<Element, boolean>();
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => visible.set(entry.target, entry.isIntersecting));
      setHeroVisible([...visible.values()].some(Boolean));
    });
    surfaces.forEach((surface) => observer.observe(surface));
    return () => observer.disconnect();
  }, [path]);

  useEffect(() => {
    const element = dialog.current;
    const open = (event: Event) => {
      if (!element || document.querySelector("dialog[open]")) return;
      setMode((event as CustomEvent<Mode>).detail === "entries" ? "entries" : "support");
      setOpen(true);
      previousFocus.current = document.activeElement as HTMLElement;
      previousOverflow.current = document.body.style.overflow;
      element.showModal();
      element.scrollTop = 0;
      document.body.style.overflow = "hidden";
    };
    window.addEventListener("motion:help-open", open);
    return () => {
      window.removeEventListener("motion:help-open", open);
      if (element?.open) document.body.style.overflow = previousOverflow.current;
    };
  }, []);

  const close = () => dialog.current?.close();

  return <>
    {path !== "/shop" && !(path === "/" && heroVisible) && <CustomerHelpButton mode="support" className="mh-floating" />}
    <dialog data-clarity-mask="true" ref={dialog} className="mh-dialog" aria-labelledby="mh-title" onClose={() => {
      setOpen(false);
      document.body.style.overflow = previousOverflow.current;
      if (previousFocus.current?.isConnected) previousFocus.current.focus();
      else document.querySelector<HTMLButtonElement>(".mc-menu-button")?.focus();
    }} onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
      <div className="mh-panel">
        <div className="mh-top"><span>MOTION / CUSTOMER CARE</span><button className="mh-close" type="button" aria-label="Close customer care" onClick={close}>×</button></div>
        <div className="mh-switch" aria-label="Customer care options">
          <button type="button" aria-pressed={mode === "entries"} onClick={() => setMode("entries")}>Check entries</button>
          <button type="button" aria-pressed={mode === "support"} onClick={() => setMode("support")}>Customer support</button>
        </div>
        <h2 id="mh-title">{mode === "entries" ? "Your shot at the keys." : "Let’s get it sorted."}</h2>
        {isOpen && (mode === "entries" ? <EntryLookup /> : <SupportAssistant />)}
      </div>
    </dialog>
  </>;
}

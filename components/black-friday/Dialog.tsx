'use client';
import { useEffect, useRef, type ReactNode } from 'react';
export function Dialog({ title, children, close, className = '' }: { title: string; children: ReactNode; close: () => void; className?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current;
    const focus = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    el?.showModal();
    document.body.style.overflow = 'hidden';
    return () => { el?.close(); document.body.style.overflow = overflow; focus?.focus(); };
  }, []);
  return <dialog ref={dialog} className={`bf-dialog ${className}`} aria-label={title} onCancel={event => { event.preventDefault(); close(); }} onClick={event => { if (event.target === event.currentTarget) close(); }}>
    <div className="bf-dialog-content"><button className="bf-dialog-close" aria-label="Close dialog" onClick={close}>×</button>{children}</div>
  </dialog>;
}


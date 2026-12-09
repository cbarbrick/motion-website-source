'use client'

import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useHydrated } from './useBrowserState'

// A full-screen popup video player. Rendered via a portal to document.body so it floats above the
// whole page — never trapped inside a parent with overflow/transform (which is what made the inline
// version render stuck in the page flow). Close via the X, backdrop click, or Escape.
export default function VideoModal({ src, poster, onClose }: { src: string; poster?: string; onClose: () => void }) {
  const mounted = useHydrated()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [onClose])

  if (!mounted) return null

  return createPortal(
    <div className="cr-modal" onClick={onClose} role="dialog" aria-modal="true">
      <button className="cr-modal-close" aria-label="Close video" onClick={onClose} type="button">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="6" y1="6" x2="18" y2="18" /><line x1="18" y1="6" x2="6" y2="18" /></svg>
      </button>
      <div className="cr-modal-inner" onClick={(e) => e.stopPropagation()}>
        <video src={src} poster={poster} controls autoPlay playsInline className="cr-modal-vid" />
      </div>
    </div>,
    document.body,
  )
}

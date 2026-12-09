'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'

export default function RevealObserver() {
  const pathname = usePathname()

  useEffect(() => {
    const els = Array.from(document.querySelectorAll('.reveal'))

    // Fail-safe: if IntersectionObserver is unavailable, reveal everything.
    if (typeof IntersectionObserver === 'undefined') {
      els.forEach((el) => el.classList.add('in'))
      return
    }

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('in')
            io.unobserve(e.target)
          }
        })
      },
      { threshold: 0.12 }
    )
    els.forEach((el) => io.observe(el))

    // Safety net: never let content stay permanently hidden if the
    // observer misses an element (stale bundle, layout race, etc.).
    const fallback = window.setTimeout(() => {
      els.forEach((el) => el.classList.add('in'))
    }, 1500)

    return () => {
      window.clearTimeout(fallback)
      io.disconnect()
    }
  }, [pathname])

  return null
}

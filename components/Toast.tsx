'use client'

import { useEffect, useState } from 'react'

export interface ToastEvent { message: string }

export default function Toast() {
  const [msg, setMsg] = useState('')
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const handler = (e: Event) => {
      const { message } = (e as CustomEvent<ToastEvent>).detail
      setMsg(message)
      setVisible(true)
      setTimeout(() => setVisible(false), 3500)
    }
    window.addEventListener('motion:toast', handler)
    return () => window.removeEventListener('motion:toast', handler)
  }, [])

  return (
    <div className={`toast${visible ? ' show' : ''}`} role="status" aria-live="polite">
      {msg}
    </div>
  )
}

export function showToast(message: string) {
  window.dispatchEvent(new CustomEvent<ToastEvent>('motion:toast', { detail: { message } }))
}

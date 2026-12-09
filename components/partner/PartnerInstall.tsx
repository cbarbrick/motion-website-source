'use client'
import { useEffect, useState } from 'react'
import { useHydrated } from '@/components/useBrowserState'

interface InstallEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
const KEY = 'motion_partner_install_dismissed'

// "Add to home screen" nudge. Android/desktop Chrome hand us an install prompt we can trigger;
// iPhone has no prompt, so we show the two taps instead. Hidden once installed or dismissed.
export default function PartnerInstall() {
  const hydrated = useHydrated()
  const [modeOverride, setMode] = useState<'none' | 'prompt' | null>(null)
  const [evt, setEvt] = useState<InstallEvent | null>(null)
  const mode = modeOverride ?? (hydrated && showIosInstructions() ? 'ios' : 'none')

  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
    let dismissed = false
    try { dismissed = localStorage.getItem(KEY) === '1' } catch { /* private mode */ }
    if (standalone || dismissed) return

    const onPrompt = (e: Event) => { e.preventDefault(); setEvt(e as InstallEvent); setMode('prompt') }
    const onInstalled = () => setMode('none')
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  if (mode === 'none') return null
  const dismiss = () => {
    try { localStorage.setItem(KEY, '1') } catch { /* ignore */ }
    setMode('none')
  }
  const install = async () => {
    if (!evt) return
    await evt.prompt()
    await evt.userChoice.catch(() => null)
    setMode('none')
  }

  return (
    <div className="pp-install">
      <div>
        <b>Add MOTION Partner to your home screen</b>
        <span>{mode === 'ios' ? 'In Safari, tap Share, then Add to Home Screen.' : 'Open it like an app, one tap from your home screen.'}</span>
      </div>
      <div className="pp-install-actions">
        {mode === 'prompt' && <button type="button" className="btn btn-primary" onClick={install}>Install</button>}
        <button type="button" className="pp-textbtn" onClick={dismiss}>Not now</button>
      </div>
    </div>
  )
}

function showIosInstructions() {
  if (window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone) return false
  try { if (localStorage.getItem(KEY) === '1') return false } catch { /* private mode */ }
  const ua = navigator.userAgent
  return /iPhone|iPad|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1)
}

'use client'

import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { ALIA_EMBED_URL, ALIA_POPUP_READY, ALIA_SCRIPT_ID, canShowAliaPopup, closeAliaPopup, observeAliaPopup, type AliaPromptPhase } from '@/lib/alia-popup'
import { observeAliaIdentification } from '@/lib/alia-identification'
import PrivacyControls from './PrivacyControls'

export default function AliaPrivacy() {
  const pathname = usePathname()
  // Restore the official embed while retaining the existing consent and route guards.
  const enabled = ALIA_POPUP_READY && canShowAliaPopup(pathname)
  const [phase, setPhase] = useState<AliaPromptPhase>('waiting')
  const started = useRef(false)

  useEffect(() => {
    if (!enabled) {
      // Removing a script tag doesn't unload its SDK. A full navigation keeps
      // the vendor out of account/support/portal and other excluded routes.
      if (started.current) {
        closeAliaPopup()
        window.location.reload()
      }
      return
    }
    const stop = observeAliaPopup(setPhase)
    const stopIdentification = observeAliaIdentification()
    // The root layout persists between public routes. Also deduplicate React's
    // development setup/cleanup cycle without inserting the vendor twice.
    if (!document.getElementById(ALIA_SCRIPT_ID)) {
      const script = document.createElement('script')
      script.id = ALIA_SCRIPT_ID
      script.src = ALIA_EMBED_URL
      script.async = true
      script.onerror = () => window.dispatchEvent(new Event('motion:alia-error'))
      document.head.appendChild(script)
    }
    started.current = true
    return () => { stopIdentification(); stop() }
  }, [enabled])

  return <PrivacyControls deferBanner={enabled && phase !== 'ready'} />
}

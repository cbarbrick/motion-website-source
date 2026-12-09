'use client'
import { useState } from 'react'
import { showToast } from '@/components/Toast'

interface Props {
  contractProgram?: boolean
  importedProgram?: boolean
  code: string
  link: string
  customerPct: number
  rate: number
  qrSvg: string // server-generated SVG markup for the link
}

// The hero of the portal home: the partner's code and link with one-tap copy / share / QR.
export default function ShareCard({ code, link, customerPct, rate, qrSvg, contractProgram = false, importedProgram = false }: Props) {
  const [showQr, setShowQr] = useState(false)
  const pretty = link.replace(/^https?:\/\/(www\.)?/, '')

  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text)
      showToast(`${what} copied`)
    } catch {
      showToast('Could not copy. Press and hold to copy it.')
    }
  }
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: 'MOTION', text: (contractProgram || importedProgram) ? 'Shop MOTION with my affiliate link' : `Use my code ${code} at MOTION`, url: link })
      else await copy(link, 'Link')
    } catch { /* share sheet dismissed */ }
  }
  const qrHref = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(qrSvg)}`

  return (
    <section className="pp-share" aria-label="Your code and link">
      <div className="pp-share-main">
        <div className="pp-kicker">{(contractProgram || importedProgram) ? "Your affiliate identifier" : "Your code"}</div>
        <button type="button" className="pp-code" onClick={() => copy(code, 'Code')} aria-label={`Copy code ${code}`}>{code}</button>
        <p className="pp-share-sub">{importedProgram ? <>Share your tracked link to earn your current {rate}% commission.</> : contractProgram ? <>Share your link to earn 15% of eligible Net Sales. No customer discount or minimum payout.</> : <>{customerPct}% off a new customer&rsquo;s first order. You earn {rate}% of every sale.</>}</p>
        <div className="pp-linkbox">{pretty}</div>
        <div className="pp-share-actions">
          <button type="button" className="btn btn-primary" onClick={() => copy(link, 'Link')}>Copy link</button>
          <button type="button" className="btn btn-ghost" onClick={share}>Share</button>
          <button type="button" className="btn btn-ghost pp-qr-toggle" onClick={() => setShowQr((s) => !s)} aria-expanded={showQr}>{showQr ? 'Hide QR' : 'QR code'}</button>
        </div>
      </div>
      <div className={`pp-qr${showQr ? ' show' : ''}`}>
        <div className="pp-qr-img" role="img" aria-label={`QR code for ${pretty}`} dangerouslySetInnerHTML={{ __html: qrSvg }} />
        <a className="pp-textbtn" href={qrHref} download={`motion-${code.toLowerCase()}-qr.svg`}>Download QR</a>
      </div>
    </section>
  )
}

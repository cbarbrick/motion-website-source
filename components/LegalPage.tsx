import type { ReactNode } from 'react'
import Link from 'next/link'
import s from './LegalPage.module.css'

export default function LegalPage({ title, intro, children, html }: { title: string; intro: string; children?: ReactNode; html: string }) {
  return <div className={s.page}>
    <header><h1>{title}</h1><p>{intro}</p><nav aria-label="Policies"><Link href="/privacy-policy">Privacy policy</Link><Link href="/terms-and-conditions">Terms &amp; conditions</Link><a href="/win/rules">Giveaway rules</a></nav></header>
    <article>{children}<div dangerouslySetInnerHTML={{ __html: html }} /></article>
    <aside><h2>Need a hand?</h2><p>Contact <a href="mailto:info@motionbrand.com">info@motionbrand.com</a> with policy or privacy questions.</p></aside>
  </div>
}

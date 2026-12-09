import type { Metadata } from 'next'
import { requirePartner } from '@/lib/affiliate-session'
import { getClaims, listResources } from '@/lib/hq-content'

export const metadata: Metadata = { title: 'Resources' }
export const dynamic = 'force-dynamic'

const ASSETS = [
  { label: 'MOTION logo', href: '/motion-logo-official.png', file: 'motion-logo.png' },
  { label: 'Blue Raspberry can', href: '/bluerasp-pouch-v3.png', file: 'motion-blue-raspberry.png' },
  { label: 'Mint can', href: '/mint-pouch-v3.png', file: 'motion-mint.png' },
  { label: 'Mango can', href: '/mango-pouch-v3.png', file: 'motion-mango.png' },
]

export default async function ResourcesPage() {
  const me = await requirePartner()
  if (me.status !== 'approved') return null
  const [claims, library] = await Promise.all([getClaims(), listResources().catch(() => [])])
  const folders = [...new Set(library.map((r) => r.folder))]
  return (
    <div className="pp-page">
      <div className="pp-head">
        <div className="pp-kicker cyan">/ Resources</div>
        <h1>What to say and what to use</h1>
      </div>
      <div className="pp-two">
        <div className="pp-card">
          <h2>Creator playbook</h2>
          <p className="pp-fine">How to talk about MOTION, content ideas and posting tips.</p>
          <a className="btn btn-primary pp-save" href="/motion-creator-playbook.pdf" download="MOTION-Creator-Playbook.pdf">Download the playbook</a>
        </div>
        <div className="pp-card">
          <h2>Brand assets</h2>
          {ASSETS.map((a) => (
            <div key={a.href} className="pp-line">
              <div><b>{a.label}</b><span>PNG, transparent</span></div>
              <a className="pp-textbtn" href={a.href} download={a.file}>Download</a>
            </div>
          ))}
        </div>
        {folders.map((folder) => (
          <div key={folder} className="pp-card">
            <h2>{folder}</h2>
            {library.filter((r) => r.folder === folder).map((r) => (
              <div key={r.id} className="pp-line">
                <div><b>{r.title}</b><span>{r.description || (r.kind === 'file' ? 'File' : 'Link')}</span></div>
                <a className="pp-textbtn" href={r.url} target="_blank" rel="noopener noreferrer">{r.kind === 'file' ? 'Download' : 'Open'}</a>
              </div>
            ))}
          </div>
        ))}
        <div className="pp-card">
          <h2>Claims you can use</h2>
          <ul className="pp-list">{claims.can.map((c) => <li key={c}>{c}</li>)}</ul>
        </div>
        <div className="pp-card">
          <h2>The rules</h2>
          <ul className="pp-list">{claims.never.map((c) => <li key={c}>{c}</li>)}</ul>
        </div>
      </div>
    </div>
  )
}

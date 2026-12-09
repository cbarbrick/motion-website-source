import type { Metadata } from 'next'
import Link from 'next/link'
import { requireAdmin } from '@/lib/hq-session'
import { getBlueprintSteps, AUTO_KEYS } from '@/lib/partner-blueprint'
import { getClaims, listAnnouncements, listResources } from '@/lib/hq-content'
import { storageReady } from '@/lib/hq-storage'
import { shortDate } from '@/lib/partner-format'
import BlueprintEditor from '@/components/hq/BlueprintEditor'
import ResourceUploader from '@/components/hq/ResourceUploader'
import { saveBlueprint, saveClaimsAction, postAnnouncement, toggleAnnouncement, addResource, removeResource } from '../../actions'

export const metadata: Metadata = { title: 'Content' }
export const dynamic = 'force-dynamic'

const TABS = [['blueprint', 'Blueprint'], ['resources', 'Resource library'], ['claims', 'Claims and rules'], ['announcements', 'Announcements']]
const size = (n: number | null) => (n == null ? '' : n > 1_048_576 ? `${(n / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)

export default async function ContentPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await requireAdmin('admin')
  const { tab: raw = 'blueprint' } = await searchParams
  const tab = TABS.some(([v]) => v === raw) ? raw : 'blueprint'

  return (
    <div className="pp-page">
      <div className="pp-head">
        <div className="pp-kicker cyan">/ Content</div>
        <h1>What partners see</h1>
        <p>Everything here shows up in the partner app as soon as you save.</p>
      </div>
      <div className="hq-tabs">{TABS.map(([v, l]) => <Link key={v} href={`/partners-hq/content?tab=${v}`} className={tab === v ? 'active' : undefined}>{l}</Link>)}</div>

      {tab === 'blueprint' && <BlueprintEditor steps={await getBlueprintSteps()} autoKeys={AUTO_KEYS} action={saveBlueprint} />}

      {tab === 'claims' && (async () => {
        const c = await getClaims()
        return (
          <form action={saveClaimsAction} className="pp-card">
            <div className="fgrid">
              <div className="field full"><label htmlFor="cl-can">Claims partners can use (one per line)</label><textarea id="cl-can" name="can" rows={7} defaultValue={c.can.join('\n')}></textarea></div>
              <div className="field full"><label htmlFor="cl-never">The rules (one per line)</label><textarea id="cl-never" name="never" rows={8} defaultValue={c.never.join('\n')}></textarea></div>
            </div>
            <button type="submit" className="btn btn-primary pp-save">Save claims and rules</button>
            <p className="pp-fine">Partners see these on their Resources page.</p>
          </form>
        )
      })()}

      {tab === 'announcements' && (async () => {
        const list = await listAnnouncements()
        return (
          <div className="hq-two">
            <form action={postAnnouncement} className="pp-card">
              <h2>Post an announcement</h2>
              <div className="fgrid">
                <div className="field full"><label htmlFor="an-title">Headline</label><input id="an-title" name="title" type="text" required maxLength={120} placeholder="Mango is back in stock" /></div>
                <div className="field full"><label htmlFor="an-body">Message</label><textarea id="an-body" name="body" rows={4} maxLength={1000} placeholder="What you want partners to know or do"></textarea></div>
              </div>
              <button type="submit" className="btn btn-primary pp-save">Post to every partner</button>
              <p className="pp-fine">Shows at the top of each partner&rsquo;s home screen. The three newest live ones are shown.</p>
            </form>
            <div className="pp-card">
              <h2>Posted</h2>
              {list.length === 0 && <p className="pp-empty">Nothing posted yet.</p>}
              {list.map((a) => (
                <div key={a.id} className="pp-line">
                  <div><b>{a.title}</b><span>{shortDate(a.createdAt)} / {a.active ? 'Live' : 'Hidden'}{a.body ? ` / ${a.body.slice(0, 80)}` : ''}</span></div>
                  <form action={toggleAnnouncement} className="hq-inline">
                    <input type="hidden" name="id" value={a.id} />
                    <button type="submit" name="op" value={a.active ? 'hide' : 'show'} className="btn btn-ghost">{a.active ? 'Hide' : 'Show'}</button>
                    <button type="submit" name="op" value="delete" className="btn btn-ghost hq-danger">Delete</button>
                  </form>
                </div>
              ))}
            </div>
          </div>
        )
      })()}

      {tab === 'resources' && (async () => {
        const list = await listResources()
        return (
          <div className="hq-two">
            <ResourceUploader storageReady={storageReady()} action={addResource} />
            <div className="pp-card">
              <h2>Library ({list.length})</h2>
              {list.length === 0 && <p className="pp-empty">Empty. Partners currently see the built-in logo, can images and playbook.</p>}
              {list.map((r) => (
                <div key={r.id} className="pp-line">
                  <div><b>{r.title}</b><span>{r.folder} / {r.kind === 'file' ? `File ${size(r.size)}` : 'Link'}{r.description ? ` / ${r.description}` : ''}</span></div>
                  <div className="hq-inline">
                    <a className="pp-textbtn" href={r.url} target="_blank" rel="noopener noreferrer">Open</a>
                    <form action={removeResource}><input type="hidden" name="id" value={r.id} /><button type="submit" className="btn btn-ghost hq-danger">Remove</button></form>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )
      })()}
    </div>
  )
}

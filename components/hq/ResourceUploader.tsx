'use client'
import { useRef, useState } from 'react'

// Add a resource: either upload a file (browser -> storage directly, then we save the record)
// or paste a link. With storage not connected, upload is disabled and links still work.
export default function ResourceUploader({ storageReady, action }: { storageReady: boolean; action: (f: FormData) => void }) {
  const form = useRef<HTMLFormElement>(null)
  const [mode, setMode] = useState<'file' | 'link'>(storageReady ? 'file' : 'link')
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [up, setUp] = useState({ url: '', path: '' })

  const submit = async (e: React.FormEvent) => {
    if (mode === 'link' || up.url) return // plain form post
    e.preventDefault()
    if (!file) { setError('Choose a file.'); return }
    setBusy(true); setError('')
    try {
      const res = await fetch('/api/hq/upload-url', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ filename: file.name, size: file.size }) })
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; uploadUrl?: string; publicUrl?: string; path?: string; error?: string }
      if (!res.ok || !data.uploadUrl || !data.publicUrl) throw new Error(data.error || 'Could not start the upload.')
      const body = new FormData()
      body.append('cacheControl', '3600')
      body.append('', file)
      const put = await fetch(data.uploadUrl, { method: 'PUT', body })
      if (!put.ok) throw new Error('The upload did not go through. Please try again.')
      setUp({ url: data.publicUrl, path: data.path || '' })
      // let React write the hidden fields, then post the form for real
      setTimeout(() => form.current?.requestSubmit(), 0)
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <form ref={form} action={action} onSubmit={submit} className="pp-card">
      <h2>Add a resource</h2>
      <div className="hq-tabs small">
        <button type="button" className={mode === 'file' ? 'active' : undefined} onClick={() => setMode('file')} disabled={!storageReady}>Upload a file</button>
        <button type="button" className={mode === 'link' ? 'active' : undefined} onClick={() => setMode('link')}>Add a link</button>
      </div>
      {!storageReady && <p className="pp-fine">File uploads switch on once Supabase storage is connected. Links work now.</p>}
      <input type="hidden" name="kind" value={mode} />
      <div className="fgrid">
        <div className="field"><label htmlFor="rs-title">Title</label><input id="rs-title" name="title" type="text" required maxLength={120} placeholder="Brand guide" /></div>
        <div className="field"><label htmlFor="rs-folder">Folder</label><input id="rs-folder" name="folder" type="text" maxLength={60} placeholder="Brand" /></div>
        <div className="field full"><label htmlFor="rs-desc">Description</label><input id="rs-desc" name="description" type="text" maxLength={400} placeholder="What it is and when to use it" /></div>
        {mode === 'link'
          ? <div className="field full"><label htmlFor="rs-url">Link</label><input id="rs-url" name="url" type="url" required placeholder="https://" /></div>
          : (
            <div className="field full"><label htmlFor="rs-file">File (up to 200 MB)</label>
              <input id="rs-file" type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              <input type="hidden" name="url" value={up.url} />
              <input type="hidden" name="storagePath" value={up.path} />
              <input type="hidden" name="mime" value={file?.type ?? ''} />
              <input type="hidden" name="size" value={file?.size ?? ''} />
            </div>
          )}
      </div>
      <button type="submit" className="btn btn-primary pp-save" disabled={busy}>{busy ? 'Uploading…' : 'Add resource'}</button>
      {error && <p className="partner-err" role="alert">{error}</p>}
    </form>
  )
}

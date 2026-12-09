'use client'
import { useState } from 'react'
import Icon from '@/components/partner/icons'

interface Step { key: string; title: string; summary: string; points: string[]; auto: boolean; cta?: { label: string; href: string } }
interface Draft { key: string; title: string; summary: string; points: string; ctaLabel: string; ctaHref: string; isNew?: boolean }

const PAGES = [
  ['', 'No button'], ['/partners/links', 'Links and code'], ['/partners/shop', 'Partner shop'], ['/partners/sales', 'Sales'],
  ['/partners/team', 'My team'], ['/partners/resources', 'Resources'], ['/partners/payouts', 'Payouts'], ['/partners/settings', 'Settings'],
]

// Edit, reorder, add and remove the steps partners follow. `autoKeys` explains which steps tick
// themselves off; those keep their key so the rule stays attached when the wording changes.
export default function BlueprintEditor({ steps, autoKeys, action }: { steps: Step[]; autoKeys: Record<string, string>; action: (f: FormData) => void }) {
  const [list, setList] = useState<Draft[]>(steps.map((s) => ({
    key: s.key, title: s.title, summary: s.summary, points: s.points.join('\n'), ctaLabel: s.cta?.label ?? '', ctaHref: s.cta?.href ?? '',
  })))
  const set = (i: number, k: keyof Draft, v: string) => setList((l) => l.map((s, j) => (j === i ? { ...s, [k]: v } : s)))
  const move = (i: number, d: number) => setList((l) => {
    const j = i + d
    if (j < 0 || j >= l.length) return l
    const n = [...l]; [n[i], n[j]] = [n[j], n[i]]
    return n
  })
  const payload = JSON.stringify(list.map((s) => ({
    key: s.isNew ? '' : s.key, title: s.title, summary: s.summary, points: s.points.split('\n'),
    cta: s.ctaHref ? { label: s.ctaLabel || 'Open', href: s.ctaHref } : undefined,
  })))

  return (
    <form action={action} className="hq-stack">
      <input type="hidden" name="steps" value={payload} />
      {list.map((s, i) => (
        <div key={s.key + i} className="pp-card hq-step">
          <div className="hq-step-head">
            <span className="pp-step-mark">{i + 1}</span>
            <span className="pp-muted">{!s.isNew && autoKeys[s.key] ? `Ticks itself off ${autoKeys[s.key]}.` : 'Partner marks this one done.'}</span>
            <div className="hq-step-tools">
              <button type="button" className="pp-burger" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up"><span className="hq-reorder">Up</span></button>
              <button type="button" className="pp-burger" onClick={() => move(i, 1)} disabled={i === list.length - 1} aria-label="Move down"><span className="hq-reorder">Down</span></button>
              <button type="button" className="pp-burger" onClick={() => setList((l) => l.filter((_, j) => j !== i))} aria-label="Remove step"><Icon name="close" size={16} /></button>
            </div>
          </div>
          <div className="fgrid">
            <div className="field full"><label>Step title</label><input type="text" value={s.title} maxLength={80} onChange={(e) => set(i, 'title', e.target.value)} /></div>
            <div className="field full"><label>One-line summary</label><input type="text" value={s.summary} maxLength={160} onChange={(e) => set(i, 'summary', e.target.value)} /></div>
            <div className="field full"><label>Points (one per line)</label><textarea value={s.points} rows={4} onChange={(e) => set(i, 'points', e.target.value)}></textarea></div>
            <div className="field"><label>Button goes to</label>
              <select value={s.ctaHref} onChange={(e) => set(i, 'ctaHref', e.target.value)}>{PAGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            </div>
            <div className="field"><label>Button label</label><input type="text" value={s.ctaLabel} maxLength={40} placeholder="Open" onChange={(e) => set(i, 'ctaLabel', e.target.value)} /></div>
          </div>
        </div>
      ))}
      <div className="hq-row">
        <button type="button" className="btn btn-ghost" onClick={() => setList((l) => [...l, { key: `new-${l.length}`, title: '', summary: '', points: '', ctaLabel: '', ctaHref: '', isNew: true }])}>Add a step</button>
        <button type="submit" className="btn btn-primary">Save blueprint</button>
      </div>
    </form>
  )
}

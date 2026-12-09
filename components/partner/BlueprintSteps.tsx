'use client'
import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import Icon from './icons'
import { showToast } from '@/components/Toast'

interface Step {
  key: string
  title: string
  summary: string
  points: string[]
  auto: boolean
  done: boolean
  cta?: { label: string; href: string }
}

export default function BlueprintSteps({ steps, currentKey }: { steps: Step[]; currentKey: string | null }) {
  const router = useRouter()
  const [open, setOpen] = useState<string | null>(currentKey)
  const [busy, setBusy] = useState('')

  const mark = async (key: string, done: boolean) => {
    setBusy(key)
    try {
      const res = await fetch('/api/affiliate/blueprint', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ step: key, done }),
      })
      if (!res.ok) throw new Error()
      router.refresh()
    } catch {
      showToast('Could not save. Please try again.')
    } finally {
      setBusy('')
    }
  }

  return (
    <ol className="pp-steps">
      {steps.map((s, i) => {
        const isOpen = open === s.key
        const state = s.done ? 'done' : s.key === currentKey ? 'current' : 'todo'
        return (
          <li key={s.key} className={`pp-step ${state}${isOpen ? ' open' : ''}`}>
            <button type="button" className="pp-step-head" onClick={() => setOpen(isOpen ? null : s.key)} aria-expanded={isOpen}>
              <span className="pp-step-mark">{s.done ? <Icon name="check" size={15} stroke={3} /> : i + 1}</span>
              <span className="pp-step-title"><b>{s.title}</b><span>{s.done ? 'Done' : s.summary}</span></span>
              <Icon name={isOpen ? "minus" : "plus"} size={16} />
            </button>
            {isOpen && (
              <div className="pp-step-body">
                <ul>{s.points.map((p) => <li key={p}>{p}</li>)}</ul>
                <div className="pp-step-actions">
                  {s.cta && <Link className="btn btn-primary" href={s.cta.href}>{s.cta.label}</Link>}
                  {!s.auto && !s.done && (
                    <button type="button" className={s.cta ? 'btn btn-ghost' : 'btn btn-primary'} onClick={() => mark(s.key, true)} disabled={busy === s.key}>
                      {busy === s.key ? 'Saving…' : 'Mark as done'}
                    </button>
                  )}
                  {!s.auto && s.done && (
                    <button type="button" className="pp-textbtn" onClick={() => mark(s.key, false)} disabled={busy === s.key}>Mark as not done</button>
                  )}
                  {s.auto && !s.done && <span className="pp-muted">This one ticks itself off.</span>}
                </div>
              </div>
            )}
          </li>
        )
      })}
    </ol>
  )
}

'use client'
import { showToast } from '@/components/Toast'

export default function CopyField({ label, value, display }: { label: string; value: string; display?: string }) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      showToast(`${label} copied`)
    } catch {
      showToast('Could not copy. Press and hold to copy it.')
    }
  }
  return (
    <div className="pp-copy">
      <div className="pp-copy-text"><span>{label}</span><b>{display ?? value}</b></div>
      <button type="button" className="btn btn-ghost" onClick={copy}>Copy</button>
    </div>
  )
}

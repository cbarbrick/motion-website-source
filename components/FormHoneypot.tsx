'use client'
export default function FormHoneypot({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return <label className="form-honeypot" aria-hidden="true">Leave this field empty<input name="company" type="text" tabIndex={-1} autoComplete="off" value={value} onChange={e => onChange(e.target.value)} /></label>
}

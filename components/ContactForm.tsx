'use client'
import { useId, useState } from 'react'
import FormHoneypot from './FormHoneypot'

export default function ContactForm({ initialMessage = '', initialTopic = 'Order question' }: { initialMessage?: string; initialTopic?: string }) {
  const id = useId()
  const [name, setName] = useState(''), [email, setEmail] = useState('')
  const [topic, setTopic] = useState(initialTopic), [message, setMessage] = useState(initialMessage)
  const [company, setCompany] = useState(''), [sending, setSending] = useState(false)
  const [status, setStatus] = useState(''), [done, setDone] = useState(false)
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (sending) return
    setSending(true); setStatus(''); setDone(false)
    try {
      const response = await fetch('/api/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, email, topic, message, company }) })
      const result = await response.json()
      if (!response.ok || !result.ok) throw new Error(result.error || 'Unable to send. Please email info@motionbrand.com.')
      setDone(true); setStatus('Message sent. The MOTION team will reply to your email.'); setMessage('')
    } catch (error) { setStatus(error instanceof Error ? error.message : 'Unable to send. Please try again.') }
    finally { setSending(false) }
  }
  return <form className="support-contact-form" onSubmit={submit}>
    <h3>Send the team a message</h3>
    <div className="support-form-grid">
      <div><label htmlFor={`${id}-name`}>Name</label><input id={`${id}-name`} autoComplete="name" required maxLength={100} value={name} onChange={e => setName(e.target.value)} /></div>
      <div><label htmlFor={`${id}-email`}>Email</label><input id={`${id}-email`} type="email" autoComplete="email" required maxLength={254} value={email} onChange={e => setEmail(e.target.value)} /></div>
    </div>
    <label htmlFor={`${id}-topic`}>What’s it about?</label>
    <select id={`${id}-topic`} value={topic} onChange={e => setTopic(e.target.value)}>{['Order question','Subscription help','Product question','Giveaway entries','Returns','Wholesale','Affiliate / creator','Something else'].map(value => <option key={value}>{value}</option>)}</select>
    <label htmlFor={`${id}-message`}>Message</label><textarea id={`${id}-message`} required minLength={10} maxLength={4000} rows={5} value={message} onChange={e => setMessage(e.target.value)} placeholder="How can we help? Include your order number if you have one." />
    <FormHoneypot value={company} onChange={setCompany} />
    <p className="form-disclosure">We use these details to answer your request. <a href="/privacy-policy">Privacy policy</a>.</p>
    {status && <p role={done ? 'status' : 'alert'}>{status}</p>}
    <button type="submit" className="support-submit" disabled={sending}>{sending ? 'Sending…' : 'Send message'}</button>
  </form>
}

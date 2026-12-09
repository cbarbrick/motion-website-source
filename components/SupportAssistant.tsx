'use client'

import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import EntryLookup from './EntryLookup'
import OrderTracking from './OrderTracking'
import ContactForm from './ContactForm'
import SubscriptionAccess from './SubscriptionAccess'
import { findSupportTopic, SUPPORT_REPLIES, type SupportTopic } from '@/lib/support-replies'
import { RETURN_POLICY_SUMMARY, RETURN_POLICY_URL } from '@/lib/return-policy'

type View = 'home' | SupportTopic

export default function SupportAssistant() {
  const id = useId()
  const [view, setView] = useState<View>('home')
  const [question, setQuestion] = useState('')
  const [contactMessage, setContactMessage] = useState('')
  const [contactTopic, setContactTopic] = useState('Something else')
  const [unmatched, setUnmatched] = useState(false)
  const reply = useRef<HTMLDivElement>(null)
  const text = view === 'contact' ? null : SUPPORT_REPLIES[view === 'home' ? (unmatched ? 'unknown' : 'welcome') : view]

  useEffect(() => { reply.current?.focus({ preventScroll: true }) }, [view])

  function selectTopic(topic: SupportTopic, message = '') {
    setContactMessage(message)
    if (topic === 'contact') setContactTopic(view === 'entries' ? 'Giveaway entries' : view === 'subscriptions' ? 'Subscription help' : view === 'tracking' || view === 'payments' ? 'Order question' : 'Something else')
    setUnmatched(false); setQuestion(''); setView(topic)
  }

  function routeQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const input = question.trim()
    if (!input) return
    const topic = findSupportTopic(input)
    if (topic) selectTopic(topic, input.length >= 10 ? input : '')
    else setUnmatched(true)
  }

  return <div className="support-assistant">
    {view !== 'home' && <button type="button" className="support-back" onClick={() => { setUnmatched(false); setView('home') }}>All help topics</button>}
    {text && <div ref={reply} tabIndex={-1} className="support-reply" role="status" aria-live="polite" aria-atomic="true"><span>Automated support</span><p>{text}</p></div>}
    {view === 'home' && <>
      <div className="support-choices">
        <button type="button" onClick={() => selectTopic('tracking')}><strong>Track my order</strong><span>Order status &amp; carrier tracking</span></button>
        <button type="button" onClick={() => selectTopic('entries')}><strong>Check my entries</strong><span>Your Urus entries &amp; estimated odds</span></button>
        <button type="button" onClick={() => selectTopic('subscriptions')}><strong>Manage or cancel subscription</strong><span>Secure access with an email login code</span></button>
        <button type="button" onClick={() => selectTopic('contact', unmatched ? question.trim() : '')}><strong>Contact the team</strong><span>Get help from a real person</span></button>
      </div>
      <form className="support-question" onSubmit={routeQuestion}><label htmlFor={`${id}-question`}>What do you need help with?</label><div><input id={`${id}-question`} value={question} maxLength={1000} onChange={e => setQuestion(e.target.value)} placeholder="Try cancel my subscription…" required /><button type="submit">Find help</button></div></form>
      <p className="support-note support-fine">Instant, preset replies. Messages reach the team when you submit the contact form.</p>
    </>}
    {(view === 'tracking' || view === 'payments') && <OrderTracking showAmounts={view === 'payments'} />}
    {view === 'entries' && <EntryLookup />}
    {view === 'subscriptions' && <SubscriptionAccess />}
    {(view === 'tracking' || view === 'payments' || view === 'entries' || view === 'subscriptions') && <button type="button" className="support-text-button support-escalate" onClick={() => selectTopic('contact', contactMessage)}>Still need help? Contact the team</button>}
    {view === 'contact' && <div ref={reply} tabIndex={-1}><p className="support-note">{RETURN_POLICY_SUMMARY} <a href={RETURN_POLICY_URL}>Return policy and order issue instructions</a>.</p><ContactForm initialMessage={contactMessage} initialTopic={contactTopic} /></div>}
  </div>
}

import { FormError, formResponse, readForm, validEmail } from '@/lib/form-security'
import { limitContactForm } from '@/lib/contact-rate-limit'

export const runtime = 'nodejs'

export async function POST(req: Request) {
  try {
    const body = await readForm(req)
    if (body.company) return Response.json({ ok: true })
    const name = typeof body.name === 'string' ? body.name.trim() : ''
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    const message = typeof body.message === 'string' ? body.message.trim() : ''
    const topic = typeof body.topic === 'string' ? body.topic.trim() : 'Support'
    if (!name || name.length > 100 || !validEmail(email) || message.length < 10 || message.length > 4000 || topic.length > 80) throw new FormError('Add your name, a valid email and a message between 10 and 4,000 characters.')
    await limitContactForm(req, email)
    const key = process.env.RESEND_API_KEY, from = process.env.SUPPORT_EMAIL_FROM || process.env.GIVEAWAY_EMAIL_FROM || process.env.AFFILIATE_EMAIL_FROM
    if (!key || !from) throw new FormError('Please email info@motionbrand.com directly while our contact form is unavailable.', 503)
    const response = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from, to: ['info@motionbrand.com'], reply_to: email, subject: `MOTION support: ${topic.replace(/[\r\n]/g, ' ')}`, text: `Name: ${name}\nEmail: ${email}\nTopic: ${topic}\n\n${message}` }), signal: AbortSignal.timeout(10000) })
    if (!response.ok) throw new FormError('Unable to send. Please email info@motionbrand.com.', 503)
    return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) { return formResponse(error) }
}

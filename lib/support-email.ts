import 'server-only'

export function supportEmailConfig() {
  const key = process.env.RESEND_API_KEY?.trim()
  const from = process.env.SUPPORT_EMAIL_FROM?.trim()
  if (!key || !from || from.length > 254 || /[\r\n]/.test(from)
    || !/^(?:[^<>]+ <)?[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+>?$/.test(from)) return null
  return { key, from }
}

export function createSupportCodeSender(config: { key: string; from: string }, fetchImpl: typeof fetch = fetch) {
  return async (email: string, code: string, id: string): Promise<boolean> => {
    if (!/^\d{6}$/.test(code)) return false
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 8_000)
    try {
      const response = await fetchImpl('https://api.resend.com/emails', {
        method: 'POST', redirect: 'error', cache: 'no-store', signal: controller.signal,
        headers: { Authorization: `Bearer ${config.key}`, 'Content-Type': 'application/json', 'Idempotency-Key': `support-code-${id}` },
        body: JSON.stringify({
          from: config.from, to: [email], reply_to: 'info@motionbrand.com',
          subject: 'Your MOTION verification code',
          text: `Your MOTION verification code is ${code}.\n\nEnter it in the same browser to view your giveaway entries or order details. It expires in 10 minutes and can be used once. Never share this code.\n\nIf you didn’t request this, you can ignore this email.`,
        }),
      })
      if (!response.ok || !response.body) return false
      const reader = response.body.getReader()
      let text = ''; let size = 0
      try {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          size += value.byteLength
          if (size > 16_384) { await reader.cancel(); return false }
          text += new TextDecoder().decode(value)
        }
      } finally { reader.releaseLock() }
      const data = JSON.parse(text)
      return typeof data.id === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(data.id)
    } catch { return false }
    finally { clearTimeout(timeout) }
    // Never log email/code/provider responses. There is no pretend-send mode.
  }
}

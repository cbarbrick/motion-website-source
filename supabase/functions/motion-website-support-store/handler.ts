type Settings = { tokenHash: string; projectUrl: string; serviceKey: string }

export function createSupportStoreHandler(settings: Settings, fetchImpl: typeof fetch = fetch) {
  const json = (value: unknown, status = 200) => Response.json(value, {
    status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  })
  return async (request: Request): Promise<Response> => {
    if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
    const token = request.headers.get('authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1]
    if (!token || !/^[a-f0-9]{64}$/.test(settings.tokenHash)) return json({ error: 'Unauthorized' }, 401)
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)))
    const expected = Uint8Array.from(settings.tokenHash.match(/../g)!, pair => parseInt(pair, 16))
    let difference = 0
    for (let i = 0; i < digest.length; i++) difference |= digest[i] ^ expected[i]
    if (difference !== 0) return json({ error: 'Unauthorized' }, 401)
    if (!settings.projectUrl || !settings.serviceKey) return json({ error: 'Unavailable' }, 503)
    if (!request.headers.get('content-type')?.startsWith('application/json')) return json({ error: 'Invalid request' }, 415)
    if (Number(request.headers.get('content-length')) > 2048 || !request.body) return json({ error: 'Invalid request' }, 413)
    try {
      const reader = request.body.getReader()
      const timer = setTimeout(() => { void reader.cancel() }, 5_000)
      let content = ''; let size = 0
      const decoder = new TextDecoder()
      try {
        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          size += value.byteLength
          if (size > 2048) { await reader.cancel(); return json({ error: 'Invalid request' }, 413) }
          content += decoder.decode(value, { stream: true })
        }
        content += decoder.decode()
      } finally { clearTimeout(timer); reader.releaseLock() }
      const body = JSON.parse(content)
      if (!body || !['limit', 'reserve', 'delivered', 'consume'].includes(body.action)
        || !body.input || typeof body.input !== 'object' || Array.isArray(body.input)) return json({ error: 'Invalid request' }, 400)
      const response = await fetchImpl(`${settings.projectUrl}/rest/v1/rpc/motion_website_support_store`, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(7_000),
        headers: { apikey: settings.serviceKey, Authorization: `Bearer ${settings.serviceKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: body.action, input: body.input }),
      })
      if (!response.ok) return json({ error: 'Verification store unavailable' }, 503)
      const result = await response.json()
      if (typeof result?.allowed !== 'boolean') return json({ error: 'Verification store unavailable' }, 503)
      return json({ allowed: result.allowed })
    } catch { return json({ error: 'Verification store unavailable' }, 503) }
  }
}

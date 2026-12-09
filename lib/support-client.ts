// Client requests need a deadline even if a network connection never completes.
// This helper never retries: a lost response may follow an accepted email request.
export async function fetchSupportJson(
  url: string,
  init: RequestInit = {},
  { timeoutMs = 20_000, fetchImpl = fetch }: { timeoutMs?: number; fetchImpl?: typeof fetch } = {},
): Promise<{ response: Response; data: Record<string, unknown> }> {
  const controller = new AbortController()
  const cancel = () => controller.abort(init.signal?.reason)
  if (init.signal?.aborted) throw new DOMException('Request cancelled', 'AbortError')
  init.signal?.addEventListener('abort', cancel, { once: true })
  let timer: ReturnType<typeof setTimeout> | undefined
  let timedOut = false
  try {
    return await Promise.race([
      (async () => {
        const response = await fetchImpl(url, { ...init, cache: 'no-store', redirect: 'error', signal: controller.signal })
        const data: unknown = await response.json()
        if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid response')
        return { response, data: data as Record<string, unknown> }
      })(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          timedOut = true
          controller.abort()
          reject(new Error('Request timed out'))
        }, timeoutMs)
      }),
    ])
  } catch {
    if (init.signal?.aborted) throw new DOMException('Request cancelled', 'AbortError')
    throw new Error(timedOut
      ? 'The request took too long to confirm. Please check your connection and try again.'
      : 'We couldn’t complete this request. Please check your connection and try again.')
  } finally {
    if (timer !== undefined) clearTimeout(timer)
    init.signal?.removeEventListener('abort', cancel)
  }
}

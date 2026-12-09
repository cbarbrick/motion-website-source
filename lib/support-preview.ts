// Shared by the server-only support helpers and Next's development config.
// A tunnel address must be explicitly configured locally, never inferred from
// caller-controlled forwarded headers or enabled for every tunnel subdomain.
export function supportPreviewOrigin(): string | null {
  if (process.env.NODE_ENV !== 'development' || process.env.VERCEL) return null
  const value = process.env.SUPPORT_PREVIEW_ORIGIN?.trim()
  if (!value) return null
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password
      && !url.search && !url.hash && url.pathname === '/'
      && !url.hostname.includes('*') ? url.origin : null
  } catch { return null }
}

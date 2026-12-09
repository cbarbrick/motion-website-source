export const dynamic = 'force-dynamic'

export function GET(request: Request) {
  // Vercel supplies country from the request IP. No IP/location is stored or
  // returned. Local/unknown/non-US requests retain opt-in; no URL override.
  const country = process.env.VERCEL === '1' ? request.headers.get('x-vercel-ip-country') : null
  return Response.json({
    mode: country === 'US' ? 'us-opt-out' : 'opt-in',
    gpc: request.headers.get('sec-gpc') === '1',
  }, { headers: {
    'Cache-Control': 'private, no-store, max-age=0',
    'CDN-Cache-Control': 'no-store',
    'Vercel-CDN-Cache-Control': 'no-store',
    'Vary': 'x-vercel-ip-country, sec-gpc',
  } })
}

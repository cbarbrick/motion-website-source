// Web app manifest for the partner portal ONLY (scope /partners), so partners can add it to their
// home screen and open it like an app. The storefront itself is not installable.
export const dynamic = 'force-static'

export function GET() {
  return new Response(
    JSON.stringify({
      name: 'MOTION Partner',
      short_name: 'MOTION',
      description: 'Your MOTION partner portal: links, sales, payouts and partner pricing.',
      id: '/partners',
      start_url: '/partners',
      scope: '/partners',
      display: 'standalone',
      orientation: 'portrait',
      background_color: '#06080e',
      theme_color: '#06080e',
      icons: [
        { src: '/partner-icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: '/partner-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: '/partner-icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
      shortcuts: [
        { name: 'Links and code', url: '/partners/links' },
        { name: 'Sales', url: '/partners/sales' },
        { name: 'Partner shop', url: '/partners/shop' },
      ],
    }),
    { headers: { 'Content-Type': 'application/manifest+json', 'Cache-Control': 'public, max-age=3600' } },
  )
}

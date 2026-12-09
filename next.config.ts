import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  experimental: {
    agentUpgrade: 'security',
  },
  // Merch product images are served from the Shopify CDN, so next/image must allow that host.
  images: {
    qualities: [75, 90],
    remotePatterns: [{ protocol: "https", hostname: "cdn.shopify.com" }],
  },
  async headers() {
    return [{ source: '/:path*', headers: [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(self)' },
    ] }];
  },
  // Urus giveaway pages are self-contained static HTML in /public (landing is config-driven;
  // rules must stay verbatim from the administrator). Serve them at clean /win and /win/rules URLs.
  async rewrites() {
    return [
      { source: "/win/rules", destination: "/win-rules.html" },
    ];
  },
  // Old Shopify storefront URLs (still indexed by Google) -> new Next.js pages.
  // 301 (permanent) so Google transfers ranking and stops showing 404s.
  async redirects() {
    return [
      { source: '/privacy', destination: '/privacy-policy', permanent: true },
      { source: '/policies/privacy-policy', destination: '/privacy-policy', permanent: true },
      { source: '/terms', destination: '/terms-and-conditions', permanent: true },
      { source: '/terms-of-service', destination: '/terms-and-conditions', permanent: true },
      { source: '/policies/terms-of-service', destination: '/terms-and-conditions', permanent: true },
      { source: "/win.html", destination: "/win", permanent: true },
      { source: "/story", destination: "/", permanent: true },
      { source: "/movement", destination: "/", permanent: true },
      { source: "/flavors", destination: "/shop", permanent: true },
      { source: "/pages/about", destination: "/", permanent: true },
      { source: "/pages/our-story", destination: "/", permanent: true },
      { source: "/pages/story", destination: "/", permanent: true },
      { source: "/pages/science", destination: "/science", permanent: true },
      { source: "/pages/faq", destination: "/faq", permanent: true },
      { source: "/pages/ambassadors", destination: "/athletes", permanent: false },
      { source: "/pages/affiliates", destination: "/affiliates", permanent: true },
      { source: "/pages/wholesale", destination: "/wholesale", permanent: true },
      { source: "/collections/:slug*", destination: "/shop", permanent: true },
      { source: "/products/:slug*", destination: "/shop", permanent: true },
      { source: "/pages/:slug*", destination: "/", permanent: true },
      { source: "/blogs/:slug*", destination: "/", permanent: true },
      { source: "/cart", destination: "/shop", permanent: true },
      // Merch page was renamed to /swag.
      { source: "/merch", destination: "/swag", permanent: true },
      { source: "/merch/:handle", destination: "/swag/:handle", permanent: true },
      // Customer accounts use Shopify's new passwordless (email-code) accounts, hosted at the
      // shopify.com/<store-id>/account URL. Sub-paths go straight there; the bare /account is a
      // branded landing page (app/account/page.tsx) so customers aren't dumped cold on Shopify.
      { source: "/account/:path+", destination: "https://shopify.com/62024319047/account", permanent: false },
    ];
  },
};

export default nextConfig;

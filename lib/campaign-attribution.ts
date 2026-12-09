const KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_id', 'utm_content', 'utm_term', 'fbclid'];

// Carry the existing analytics/pixel inputs; do not create a second tracker.
export function campaignQuery(search: string): string {
  const source = new URLSearchParams(search);
  const result = new URLSearchParams();
  for (const key of KEYS) {
    const value = source.get(key);
    if (value && value.length <= (key === 'fbclid' ? 512 : 100) && !/[\u0000-\u001f]/.test(value)) result.set(key, value);
  }
  return result.toString();
}

export function withCampaignQuery(href: string, origin: string, attribution: string): string {
  const url = new URL(href, origin);
  if (url.origin !== origin || !/^https?:$/.test(url.protocol)) return href;
  for (const [key, value] of new URLSearchParams(campaignQuery(attribution))) {
    if (!url.searchParams.has(key)) url.searchParams.set(key, value);
  }
  return url.pathname + url.search + url.hash;
}

'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { campaignQuery, withCampaignQuery } from '@/lib/campaign-attribution';

export default function CampaignAttribution() {
  const router = useRouter();
  useEffect(() => {
    const storageKey = 'motion_campaign_query';
    const current = () => {
      const query = campaignQuery(window.location.search);
      try {
        if (query) sessionStorage.setItem(storageKey, query);
        return query || campaignQuery(sessionStorage.getItem(storageKey) ?? '');
      } catch { return query; }
    };
    current();
    const carry = (event: MouseEvent) => {
      const anchor = event.target instanceof Element ? event.target.closest('a') : null;
      if (!anchor || anchor.hasAttribute('download') || event.defaultPrevented || event.button !== 0) return;
      const url = new URL(anchor.href);
      if (url.origin !== window.location.origin || !/^https?:$/.test(url.protocol)) return;
      const href = withCampaignQuery(url.href, window.location.origin, current());
      if (href === url.pathname + url.search + url.hash) return;
      anchor.href = href;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || (anchor.target && anchor.target !== '_self')) return;
      event.preventDefault();
      event.stopPropagation();
      router.push(href);
    };
    document.addEventListener('click', carry, true);
    return () => document.removeEventListener('click', carry, true);
  }, [router]);
  return null;
}

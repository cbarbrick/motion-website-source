"use client";
import { ENTRY_MULTIPLIER, SUBSCRIPTION_ENTRIES_PER_DOLLAR } from "@/lib/campaign";
import { usePathname } from "next/navigation";
import { getCreator } from "@/lib/creators";
import { useCampaign } from "./CampaignClock";
import { blackFridayActive } from "@/lib/black-friday-offer";
import styles from "./AnnounceBar.module.css";

export default function AnnounceBar() {
  const { live, now } = useCampaign(0);
  const path = usePathname();
  const creatorSlug = path.match(/^\/c\/([^/]+)$/)?.[1];
  const creator = creatorSlug ? getCreator(creatorSlug) : undefined;


  if (path === "/swag" || path.startsWith("/swag/")) return null;

  // Creator-specific offers must not be presented as the standard STEVE offer.
  if (creator && creator.slug !== "steve") {
    return <aside className={styles.bar} aria-label="Creator offer">
      <a className={styles.creatorOffer} href="#get">
        <span className={styles.code}>CODE {creator.discountCode}</span>
        <strong>{creator.discountPct}% OFF WITH {creator.name.toUpperCase()}</strong>
      </a>
    </aside>;
  }

  if (!blackFridayActive(now || undefined)) return <aside className={styles.bar}><a href="/shop">Build your Mint and Mango mix</a></aside>;

  return (
    <aside className={styles.bar} aria-label="MOTION offers">
      <a className={styles.offer} href="/shop?customer=existing"><strong>35% OFF ONE-TIME POUCH ORDERS</strong></a>
      <a className={styles.offer} href="/shop"><strong>50% OFF YOUR FIRST SUBSCRIPTION BOX</strong><span className={styles.terms}>Applied automatically</span></a>
      {live && <a className={styles.bonus} href="/win">
        <span>{ENTRY_MULTIPLIER}X ENTRIES · {SUBSCRIPTION_ENTRIES_PER_DOLLAR} PER $1</span>
      </a>}
    </aside>
  );
}

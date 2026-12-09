"use client";

import { SUBSCRIPTION_ENTRIES_PER_DOLLAR } from "@/lib/campaign";
import { useCampaign } from "./CampaignClock";
import styles from "./ProductGiveawayNote.module.css";

export default function ProductGiveawayNote({ product, compact = false }: { product: "Capsules" | "Merch"; compact?: boolean }) {
  const { live } = useCampaign(0);
  if (!live) return null;
  const content = <>
    <p>Once you have subscribed, earn <strong>{SUBSCRIPTION_ENTRIES_PER_DOLLAR} entries per whole $1</strong> on {product.toLowerCase()}, including one-time purchases. After discounts, before tax and shipping. Use the same email as your subscription at checkout.</p>
    <a href="/win#entry-offer">Giveaway details</a>
    <p className={styles.legal}>No purchase necessary. A purchase will not improve your chances of winning. <a href="/win/rules#mail">Free entry &amp; rules</a>.</p>
  </>;
  if (compact) return <details className={`${styles.note} ${styles.compact}`}>
    <summary>Giveaway entries for subscribers <span aria-hidden="true">+</span></summary>
    {content}
  </details>;
  return <aside className={styles.note} aria-label="Giveaway eligibility">
    <h3>Subscribed? Your {product.toLowerCase()} {product === "Merch" ? "earns" : "earn"} entries.</h3>
    {content}
  </aside>;
}

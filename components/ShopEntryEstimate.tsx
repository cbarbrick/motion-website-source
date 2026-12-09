import { subscriptionEntryBreakdown } from "@/lib/campaign";
import styles from "./Shop.module.css";

const number = (value: number) => value.toLocaleString("en-US");

export default function ShopEntryEstimate({ total, now, explanationInDetails = false }: { total: number; now: number; explanationInDetails?: boolean }) {
  const entries = subscriptionEntryBreakdown(total, new Date(now));
  const explanation = <p className={styles.entryPreviewMath}>These are estimated entries. <a href="/win">Visit the giveaway page</a> and review all necessary rules and requirements for your entries to count.</p>;

  return <div className={styles.entryPreview} role="region" aria-label="Estimated Urus entries">
    <p className={styles.entryPreviewHeading} aria-live="polite" aria-atomic="true">
      <b>{number(entries.totalEntries)}</b> estimated Urus entries
    </p>
    {!explanationInDetails && explanation}
    <p className={styles.entryPreviewMath}>
      ${total.toFixed(2)} eligible spend: {number(entries.eligibleDollars)} whole dollars × {entries.entriesPerDollar} entries per $1 = {number(entries.totalEntries)} estimated entries.
    </p>
    <details className={styles.entryDetails}>
      <summary aria-label="Entry details"><span aria-hidden="true">+</span></summary>
      {explanationInDetails && explanation}
      <p>Calculated after discounts, before tax and shipping. Complete the <a href="/win">entry checklist</a>.</p>
      <p>No purchase necessary. A purchase will not improve your chances of winning. <a href="/win/rules#mail">Free mail-in entry</a> available. Eligibility and <a href="/win">entry requirements</a> apply. <a href="/win/rules">Official rules</a>.</p>
    </details>
  </div>;
}

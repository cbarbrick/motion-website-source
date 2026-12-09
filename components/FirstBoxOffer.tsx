import styles from "./FirstBoxOffer.module.css";

// Presentation only. Checkout attribution is resolved independently from links.
export type ReferralOffer = { code: string; athleteName: string; displayOnly?: boolean };

// The existing subscription selling plan includes these savings in the shown
// price. Name the promotion without implying a second coupon was sent to Shopify.
export default function FirstBoxOffer({ total, regularTotal, referral, isSubscription = true }: {
  total: number;
  regularTotal: number;
  referral?: ReferralOffer;
  isSubscription?: boolean;
}) {
  const hasSavings = isSubscription && Number.isFinite(total) && Number.isFinite(regularTotal) && total > 0 && regularTotal > total;
  const percent = hasSavings ? Math.round((regularTotal - total) / regularTotal * 100) : 0;

  if (referral) return <aside className={styles.referralOffer} aria-label={`${referral.code} referral offer`}>
    {hasSavings ? <div className={styles.referralSavings}>
      <strong>{percent}% OFF</strong>
      <span>Your first subscription box</span>
    </div> : <span className={styles.referralMessage}>Your athlete referral is included.</span>}
    <p className={styles.referralNote}>{hasSavings
      ? "First-box savings apply automatically."
      : "Offers apply automatically in your cart."}</p>
    <div className={styles.codeRow}>
      <input className={styles.codeInput} aria-label="Applied referral code" type="text" value={referral.code} readOnly spellCheck={false} />
      <span className={styles.applied}><span aria-hidden="true">✓</span> Referral applied</span>
    </div>
  </aside>;

  if (!hasSavings) return null;

  return <aside className={styles.offer} aria-label="First subscription offer">
    <span className={styles.title}><strong>{percent}% off</strong> your first box</span>
    <span className={styles.note}>Applied automatically. No code needed.</span>
  </aside>;
}

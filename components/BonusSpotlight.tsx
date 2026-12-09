import ShopLink from "./ShopLink";
import Link from "next/link";
import BonusFilm from "./BonusFilm";
import { ENTRY_MULTIPLIER, ORIGINAL_ENTRIES_PER_DOLLAR, SUBSCRIPTION_ENTRIES_PER_DOLLAR } from "@/lib/campaign";
import styles from "./BonusSpotlight.module.css";

export default function BonusSpotlight() {
  return (
    <section className={styles.spotlight} id="bonus" aria-labelledby="bonus-headline">
      <div className={styles.composition}>
        <figure className={styles.prize}>
          <BonusFilm />
        </figure>
        <div className={styles.content}>
          <h2 className={styles.heading} id="bonus-headline">
            <span className={styles.entryRate}>{SUBSCRIPTION_ENTRIES_PER_DOLLAR}</span><span>ENTRIES PER $1.</span>
          </h2>
          <p className={styles.offerLine}>
            <strong>{ENTRY_MULTIPLIER}X ENTRIES on pouch subscriptions.</strong>
            <span>{ENTRY_MULTIPLIER} times the original {ORIGINAL_ENTRIES_PER_DOLLAR} entries per $1. Earn {SUBSCRIPTION_ENTRIES_PER_DOLLAR} per whole eligible dollar.</span>
            <span>Products bought with or after your subscription contribute to estimated entries, including one-time purchases.</span>
          </p>
          <ShopLink className={styles.button}>SHOP SUBSCRIPTIONS</ShopLink>
          <a className={styles.checklist} href="/win">Complete all entry steps</a>
        </div>
      </div>
      <div className={styles.finePrint}>
        <p>No purchase necessary. A purchase will not improve your chances of winning. <a href="/win/rules#mail">Free mail-in entry available.</a> Eligibility and all entry requirements apply. <a href="/win/rules">Official rules.</a></p>
        <details className={styles.details}>
          <summary>Entry details <span aria-hidden="true">+</span></summary>
          <div>
            <p>Start a MOTION subscription. Then shop <Link href="/capsules">capsules</Link> or <Link href="/swag">merch</Link> for more entries and complete the <a href="/win">entry checklist</a>. Use the same email at checkout and on the giveaway signup.</p>
            <p>Earn {SUBSCRIPTION_ENTRIES_PER_DOLLAR} entries per whole $1 of eligible pouch subscription spend. Products bought with or after your paid subscription, including one-time pouches, capsules and merch, contribute an estimated {SUBSCRIPTION_ENTRIES_PER_DOLLAR} entries per whole $1. Use the same email as your subscription at checkout. Entries are calculated after discounts, before tax and shipping. Giveaway ends November 12, 2026 at 11:59 P.M. ET. Review all rules and requirements on the giveaway page for entries to count.</p>
          </div>
        </details>
      </div>
    </section>
  );
}

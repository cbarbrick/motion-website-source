import type { ReactNode } from "react";
import { ENTRY_MULTIPLIER, SUBSCRIPTION_ENTRIES_PER_DOLLAR } from "@/lib/campaign";
import styles from "./Shop.module.css";

export default function ShopBonusOffer({ children }: { children: ReactNode }) {
  return <aside className={styles.bonusOffer} aria-label={`${SUBSCRIPTION_ENTRIES_PER_DOLLAR} giveaway entries per dollar`}>
    <div className={styles.bonusHeadline}>
      <strong>{SUBSCRIPTION_ENTRIES_PER_DOLLAR}</strong>
      <div><b>ENTRIES<br />PER $1.</b><span>{ENTRY_MULTIPLIER}X entries with your subscription</span></div>
    </div>
    {children}
  </aside>;
}

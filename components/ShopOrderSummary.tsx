import { onceePerCan } from "@/lib/buybox-v2";
import styles from "./Shop.module.css";

const money = (n: number) => `$${n.toFixed(2)}`;
const round = (n: number) => Math.round(n * 100) / 100;

export default function ShopOrderSummary({ isSub, count, total, renewal }: {
  isSub: boolean; count: number; total: number; renewal: number;
}) {
  const oneTime = round(onceePerCan(count) * count);
  const memberSaving = Math.max(0, round(oneTime - renewal));
  const firstBoxExtra = Math.max(0, round(renewal - total));
  const totalSaving = Math.max(0, round(oneTime - total));
  return <div className={styles.orderSummary}>
    {isSub && <details className={styles.savingsDetails}>
      <summary>Save {money(totalSaving)} on your first box <span>View savings</span></summary>
      <dl className={styles.priceMath} aria-label="Subscription savings breakdown">
        <div><dt>{count} cans, one-time price</dt><dd>{money(oneTime)}</dd></div>
        <div><dt>Subscription savings</dt><dd>−{money(memberSaving)}</dd></div>
        <div className={styles.extraSaving}><dt>Extra first-box discount</dt><dd>−{money(firstBoxExtra)}</dd></div>
        <div><dt>First-box total</dt><dd>{money(total)}</dd></div>
      </dl>
    </details>}
  </div>;
}

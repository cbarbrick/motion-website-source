import { pageMetadata } from '@/lib/site';
import type { Metadata } from "next";
import { CustomerHelpButton } from "@/components/CustomerHelp";
import { NextMove, PageButton } from "@/components/PageKit";
import SubscriptionAccess from '@/components/SubscriptionAccess';
import { MOTION_ACCOUNT_URL } from '@/lib/support-links';
import s from "@/components/PageKit.module.css";
import a from './account.module.css';
export const metadata: Metadata = pageMetadata('/account', { robots: { index: false, follow: false }, title: "Manage or Cancel Your Subscription | MOTION", description: "Securely manage or cancel your MOTION subscription with your checkout email and a one-time login code. Access orders and delivery details." });
export default function AccountPage() {
  return <div className={s.page}>
    <section className={a.hero}>
      <div>
        <h1>Your routine.<br /><span>Your rules.</span></h1>
        <p className={a.description}>Manage your deliveries or cancel your subscription. Verify your checkout email to get started.</p>
        <div className={a.links}><PageButton href={MOTION_ACCOUNT_URL} secondary>View my orders</PageButton><CustomerHelpButton mode="support" className={s.secondaryButton} /></div>
      </div>
      <SubscriptionAccess />
    </section>
    <NextMove title="Trouble signing in?" description="Use the email from your subscription confirmation. If your code doesn’t arrive or you can’t find your subscription, the MOTION team can help." href="/support#contact" label="Get subscription help" />
  </div>;
}

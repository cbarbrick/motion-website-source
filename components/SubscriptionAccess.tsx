import { MOTION_SUBSCRIPTION_URL } from '@/lib/support-links'
import s from './SubscriptionAccess.module.css'

export default function SubscriptionAccess() {
  return <div className={s.card}>
    <h2>Manage or cancel.</h2>
    <p className={s.intro}>Your subscription, securely in your hands.</p>
    <a className={s.button} href={MOTION_SUBSCRIPTION_URL} referrerPolicy="no-referrer">Manage or cancel subscription</a>
    <p className={s.note}>Continues to MOTION’s secure portal, powered by Recharge. Opening it won’t change your subscription.</p>
    <ol className={s.steps}>
      <li><strong>Use your checkout email</strong><span>Enter it in the secure subscription portal.</span></li>
      <li><strong>Enter your login code</strong><span>Check your email for a four-digit code. No password needed.</span></li>
      <li><strong>Choose your subscription</strong><span>Review your next delivery, or select Cancel subscription and confirm.</span></li>
    </ol>
    <p className={s.policy}>Cancellation stops future renewals. It doesn’t automatically cancel or refund an order already processed.</p>
  </div>
}

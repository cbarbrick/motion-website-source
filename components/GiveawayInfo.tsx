'use client'
import { useCampaign } from './CampaignClock'
import { subscriptionEntries, SUBSCRIPTION_ENTRIES_PER_DOLLAR } from '@/lib/campaign'
// Homepage "Official Giveaway" section — how entries work, the after-subscribe checklist, and
// subscription entry math. Mirrors the /win details so the buy page carries the giveaway framing.
// Hidden when the giveaway switch is off / past the end date (§6).

export default function GiveawayInfo() {
  const { now, live } = useCampaign(0)
  if (!live) return null
  return (
    <section className="gwinfo">
      <div className="wrap">
        <h2 className="gwinfo-h">Your MOTION. Your shot at the Urus.</h2>
        <p className="gwinfo-sub">MOTION &amp; SteveWillDoIt are giving away a custom 2019 Lamborghini Urus: a $240,000 Grand Prize. Sept 11 &ndash; Nov 12, 2026. One winner takes the keys.</p>

        <div className="gwinfo-grid">
          <div className="gwinfo-card">
            <h3>How entries work</h3>
            <ul className="gwinfo-rows">
              <li><span>Every $1 of your subscription<small>pre-tax &middot; every month it renews</small></span><b>{SUBSCRIPTION_ENTRIES_PER_DOLLAR} entries</b></li>
              <li><span>Capsules &amp; merch<small>per whole $1, once subscribed · includes one-time purchases</small></span><b>{SUBSCRIPTION_ENTRIES_PER_DOLLAR} entries</b></li>
              <li><span>3-can subscription<small>$29.97 / month</small></span><b>{subscriptionEntries(29.97, new Date(now))} entries</b></li>
              <li><span>5-can subscription<small>$44.95 / month</small></span><b>{subscriptionEntries(44.95, new Date(now))} entries</b></li>
              <li><span>One-time pouch orders<small>excluded from purchase entries</small></span><b className="gwinfo-zero">0 entries</b></li>
              <li><span>Free mail-in entry<small>no purchase necessary &middot; one per envelope</small></span><b><a href="/win/rules#mail">See entry details</a></b></li>
            </ul>
          </div>

          <div className="gwinfo-card">
            <h3>After your purchase, lock it in</h3>
            <p className="gwinfo-note">The Official Rules require these too. Two minutes, once. Then your entries count and keep stacking every month.</p>
            <ol className="gwinfo-steps">
              <li><b>Sign up at stevewilldoit.com</b>. Use the same email as your order.</li>
              <li><b>Follow</b> @motionpouches, @Davidleesaylor and @Stevewilldoit.</li>
            </ol>
            <a className="gwinfo-cta" href="/win">Finish your checklist</a>
          </div>
        </div>

        <div className="gwinfo-mult">
          <div className="gwinfo-mult-h">Your entry options</div>
          <div className="gwinfo-mult-grid">
            <div><b>{SUBSCRIPTION_ENTRIES_PER_DOLLAR} / $1</b><span>Eligible pouch subscription spend</span></div>
            <div><b>Nov 12</b><span>Giveaway entry deadline</span></div>
            <div><b>No purchase necessary</b><span>Free mail-in entry available</span></div>
            <div><b><a href="/win/rules#mail">Official Rules</a></b><span>Mail-in entry details</span></div>
          </div>
        </div>

        <p className="gwinfo-legal">NO PURCHASE NECESSARY. A purchase will not improve your chances of winning. Open to legal residents of the 50 U.S. states + DC, 18+/age of majority. Void where prohibited. Sept 11 &ndash; Nov 12, 2026. See the <a href="/win/rules">Official Rules</a> for entry, odds, ARV &amp; free mail-in entry. Not sponsored by Instagram, Meta, YouTube or Google.</p>
      </div>
    </section>
  )
}

"use client";
import { ENTRY_MULTIPLIER, SUBSCRIPTION_ENTRIES_PER_DOLLAR } from "@/lib/campaign";
import { useCampaign } from "./CampaignClock";
export default function GiveawayBand() {
  const { live } = useCampaign(0);
  if (!live) return null;
  return (
    <section className="mc-shop-offer">
      <div>
        <span>
          {ENTRY_MULTIPLIER}X ENTRIES · {SUBSCRIPTION_ENTRIES_PER_DOLLAR} PER $1
        </span>
        <h2>your daily motion. a shot at the Urus.</h2>
        <p>
          Pouch subscriptions earn {SUBSCRIPTION_ENTRIES_PER_DOLLAR} entries per whole $1. Once subscribed, capsules and merch earn the same rate, including one-time purchases. See the entry details and checklist.
        </p>
      </div>
      <a className="mc-text-link" href="/win">
        how to enter
      </a>
    </section>
  );
}

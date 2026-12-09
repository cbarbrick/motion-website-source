"use client";
import { useCampaign } from "./CampaignClock";
export default function GiveawayUpdates() {
  const { live } = useCampaign(0);
  if (!live) return null;
  return (
    <button
      type="button"
      className="mc-updates-button"
      onClick={() => window.dispatchEvent(new Event("motion:welcome-open"))}
    >
      Get giveaway updates
    </button>
  );
}

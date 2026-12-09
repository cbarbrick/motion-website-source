import { SUBSCRIPTION_ENTRIES_PER_DOLLAR } from "@/lib/campaign";
import { pageMetadata } from '@/lib/site';
import type { Metadata } from "next";
import GiveawayDetails from "@/components/GiveawayDetails";
export const dynamic = "force-dynamic";
export const metadata: Metadata = pageMetadata('/win', {
  title: "Win the MOTION Urus | Entry checklist & giveaway details",
  description:
    `A custom Lamborghini Urus. Giveaway ends November 12, 2026. Earn ${SUBSCRIPTION_ENTRIES_PER_DOLLAR} entries per $1 on pouch subscriptions. Products bought with or after a paid subscription contribute to estimated entries, including one-time purchases. Free mail-in entry available.`,
});
export default function WinPage() {
  // Server-rendered request timestamp keeps the initial countdown consistent at hydration.
  // eslint-disable-next-line react-hooks/purity
  return <GiveawayDetails initialNow={Date.now()} />;
}

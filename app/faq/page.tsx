import { pageMetadata } from '@/lib/site';
import type { Metadata } from "next";
import HelpCenter from "@/components/HelpCenter";

export const metadata: Metadata = pageMetadata('/faq', {
  title: "Good to Know | Help & Customer Support | MOTION",
  description:
    "Find answers about MOTION ingredients, orders, subscriptions, and the Lamborghini Urus giveaway. Contact the team at info@motionbrand.com.",
});

export default function FaqPage() {
  return <HelpCenter />;
}

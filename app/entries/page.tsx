import { pageMetadata } from '@/lib/site';
import type { Metadata } from "next";
import { CustomerHelpButton } from "@/components/CustomerHelp";
import { DetailRows, NextMove, PageButton, PageHero } from "@/components/PageKit";
import s from "@/components/PageKit.module.css";
export const metadata: Metadata = pageMetadata('/entries', { robots: { index: false, follow: false }, title: "Check Your Giveaway Entries | MOTION", description: "Verify your email to see estimated purchase entries and recorded MOTION Lamborghini Urus giveaway entries." });
export default function EntriesPage() {
  return <div className={s.page}>
    <PageHero title={<>Your shot<br /><span>at the keys.</span></>} description="Verify your email to see estimated entries from your subscription and products bought with it or afterward." image="/campaign/urus-cutout.webp" imageAlt="The custom blue and black MOTION Lamborghini Urus"><CustomerHelpButton mode="entries" className={s.button} /><PageButton href="/win" secondary>Giveaway details</PageButton></PageHero>
    <section className={`${s.section} ${s.split}`}><div><h2>A little<br /><span>clarity.</span></h2></div><DetailRows items={[
      {title:"Verify your email",body:"Use the email on your order or Shopify customer profile. We also check matching orders on that customer record when their checkout email is missing. Enter the one-time code we send you to see your estimates."},
      {title:"The rate follows your purchase",body:"Orders placed from November 2, 2026 at 5:40:27 p.m. Eastern earn an estimated 50 entries per whole eligible $1. Earlier orders keep their historical promotional rates. Your results show a breakdown when your orders use different rates."},
      {title:"Check the entry requirements",body:"Your order and the required giveaway steps both matter. Review the entry checklist and Official Rules for the full details."},
      {title:"Something doesn’t look right?",body:"Email info@motionbrand.com with your checkout email and order number so the team can investigate."},
    ]} /></section>
    <section className={s.section}><p className={s.note}>No purchase necessary. A purchase will not improve your chances of winning. Eligibility and entry requirements apply. <a href="/win/rules#mail">Free mail-in entry</a>. <a href="/win/rules">Official Rules</a>.</p></section>
    <NextMove title="Need entry help?" description="Get your order details together and contact the MOTION team." href="/support" label="Get support" />
  </div>;
}

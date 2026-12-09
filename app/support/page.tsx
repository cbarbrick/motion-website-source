import { pageMetadata } from '@/lib/site';
import type { Metadata } from "next";
import ContactForm from "@/components/ContactForm";
import { CustomerHelpButton } from "@/components/CustomerHelp";
import { NextMove, PageButton, PageHero } from "@/components/PageKit";
import s from "@/components/PageKit.module.css";
import { DAMAGED_ORDER_INSTRUCTIONS, RETURN_POLICY_SCOPE, RETURN_POLICY_SUMMARY, RETURN_POLICY_URL, WRONG_ORDER_INSTRUCTIONS } from "@/lib/return-policy";
export const metadata: Metadata = pageMetadata('/support', { title: "Customer Support | We’re Here to Help | MOTION", description: "Get help with MOTION orders, tracking, subscriptions and giveaway entries. Contact info@motionbrand.com." });
const routes = [
  {title:"Track a package",description:"Open the tracking link in your shipping email, or review your order through your account.",href:"/account"},
  {title:"Manage or cancel a subscription",description:"Sign in securely with your checkout email and a one-time code to manage your deliveries or cancel.",href:"/account"},
  {title:"Check your entries",description:"Verify your giveaway email to see your recorded entries and estimated odds.",href:"/entries"},
  {title:"Find an answer",description:"Browse product details, shipping questions, subscription help and giveaway information.",href:"/faq"},
];
export default function SupportPage() {
  return <div className={s.page}>
    <PageHero title={<>Let’s get<br /><span>it sorted.</span></>} description="A package, a subscription, or a quick question. Start here and we’ll help you find your next step."><CustomerHelpButton mode="support" className={s.button} /><PageButton href="mailto:info@motionbrand.com" secondary>Email the team</PageButton></PageHero>
    <section className={s.section} aria-label="Choose a support topic"><div className={s.routeGrid}>{routes.map(route => <a className={s.routeLink} href={route.href} key={route.title}><h3>{route.title}</h3><p>{route.description}</p></a>)}</div></section>
    <section className={`${s.section} ${s.split}`} id="contact"><div><h2>Talk to<br /><span>the team.</span></h2></div><div className={s.copy}><p>Include your checkout email, order number if you have one, and a short description of what you need. For a damaged or incorrect order, email a photo to the team.</p><p><a className={s.contactAddress} href="mailto:info@motionbrand.com">info@motionbrand.com</a></p><p className={s.note}>Customer support can look up recent orders after email verification. For help from a person, submit the form below and the team will reply by email.</p></div></section>
    <section className={`${s.section} ${s.split}`} id="returns"><div><h2>Returns and<br /><span>order issues.</span></h2></div><div className={s.copy}><p>{RETURN_POLICY_SUMMARY}</p><p>{RETURN_POLICY_SCOPE}</p><h3>If we sent the wrong order</h3><p>{WRONG_ORDER_INSTRUCTIONS}</p><h3>If your order arrives damaged</h3><p>{DAMAGED_ORDER_INSTRUCTIONS}</p><p><a href={RETURN_POLICY_URL}>Read the full return policy</a></p></div></section>
    <section className={s.section} aria-label="Email support"><ContactForm /></section>
    <NextMove title="The answers, in one place." description="Get to know the formula, the flavors, and how MOTION works." href="/faq" label="Browse the FAQ" />
  </div>;
}

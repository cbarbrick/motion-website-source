import { pageMetadata } from '@/lib/site';
import type { Metadata } from "next";
import { DetailRows, NextMove, PageButton, PageHero, PageQuestions } from "@/components/PageKit";
import s from "@/components/PageKit.module.css";
export const metadata: Metadata = pageMetadata('/wholesale', { title: "Wholesale | Stock MOTION", description: "Bring MOTION performance pouches to your store. Apply for wholesale pricing, ordering and retail support." });
const APPLY = process.env.NODE_ENV === "development"
  ? "/wholesale/apply"
  : "https://shop.motionpouches.com/pages/wholesale-signup-form";
const LOGIN = "https://shop.motionpouches.com/account/login";
export default function WholesalePage() {
  return <div className={s.page}>
    <PageHero title={<>Made for<br /><span>your shelves.</span></>} description="Three flavors. One standout can. Bring MOTION performance pouches to your customers." product={{label:"Mango",theme:"mango",image:"/mango-pouch-v3.png"}}>
      <PageButton href={APPLY}>Apply for wholesale</PageButton><PageButton href={LOGIN} secondary>Wholesale sign in</PageButton>
    </PageHero>
    <div className={s.factRow}><div><strong>3</strong><span>Distinct flavors</span></div><div><strong>20</strong><span>Pouches per can</span></div><div><strong>40 MG</strong><span>Natural caffeine / pouch</span></div><div><strong>ZERO</strong><span>Nicotine + tobacco</span></div></div>
    <section className={`${s.section} ${s.split}`}>
      <div><h2>A clear path<br /><span>to your first order.</span></h2></div>
      <DetailRows items={[
        {title:"Tell us about your business",body:"Apply through the wholesale portal with your business and store details."},
        {title:"Get the details",body:"The team reviews your application and confirms pricing, order requirements, and the terms for your account."},
        {title:"Order and restock",body:"Approved accounts can sign in to view wholesale pricing and place orders through the wholesale portal."},
      ]} />
    </section>
    <section className={`${s.section} ${s.split}`}>
      <div><h2>Let’s talk<br /><span>details.</span></h2><p className={s.lead}>Stores, gyms, specialty retailers, and distributors: tell us what you have in mind.</p></div>
      <PageQuestions items={[
        {question:"What’s the minimum opening order?",answer:"Opening quantities and pricing are confirmed by the wholesale team for your account. Include your store count and expected order size in your application."},
        {question:"How do I see wholesale prices?",answer:"Apply through the wholesale portal. Approved partners can sign in to view the pricing available to their account."},
        {question:"What are the payment and shipping terms?",answer:"The team will confirm payment requirements, shipping options, and lead times before you place your order."},
        {question:"Who can help with retail materials?",answer:"Email info@motionbrand.com with your business name and the materials you need. The team can confirm current display and marketing options."},
      ]} />
    </section>
    <NextMove title="Let’s stock MOTION." description="Start with your business details. We’ll help with the next step." href={APPLY} label="Apply for wholesale" />
  </div>;
}

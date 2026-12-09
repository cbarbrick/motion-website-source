import { pageMetadata } from '@/lib/site';
import type { Metadata } from "next";
import StoreLocator from "@/components/StoreLocator";
import { NextMove } from "@/components/PageKit";
import s from "@/components/PageKit.module.css";
import locator from "@/components/StoreLocator.module.css";
export const metadata: Metadata = pageMetadata('/stores', { title: "Find MOTION | Store Locator", description: "Find MOTION near you. Explore the retailer map, search by ZIP code, city, or store name, and get directions." });
export default function StoresPage() {
  return <div className={`${s.page} ${locator.page}`}>
    <section className={locator.intro}>
      <div><h1>FIND YOUR <span>MOTION.</span></h1></div>
      <p>Your next stop starts here. Explore the map to find a retailer near you.</p>
    </section>
    <section id="retailer-locator" aria-label="Search MOTION retailers"><StoreLocator /></section>
    <NextMove title="Make room for MOTION." description="Own a store? Let’s talk about bringing the three flavors to your shelves." href="/wholesale" label="Become a retailer" />
  </div>;
}

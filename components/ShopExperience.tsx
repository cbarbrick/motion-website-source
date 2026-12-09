"use client";

import { useState } from "react";
import type { CSSProperties } from "react";
import type { Product, ProductVariant, SellingPlan } from "@/lib/types";
import type { ShopGoal } from '@/lib/welcome-offer';
import { shopFlavor } from "@/lib/shop-flavors";
import { ACTIVE_INGREDIENT_COUNT, CAFFEINE_PER_POUCH_MG, CAFFEINE_SOURCE_NOTE } from "@/lib/product-facts";
import BuildABox from "./BuildABox";
import { useBundleExperiment } from "./useBundleExperiment";
import FlavorGallery from "./FlavorGallery";
import ShopLiquid from "./ShopLiquid";
import ShopMoreEntries from './ShopMoreEntries';
import styles from "./Shop.module.css";

const SHOP_FACTS = [
  { value: "20", unit: "", label: "POUCHES PER CAN" },
  { value: String(CAFFEINE_PER_POUCH_MG), unit: "MG", label: "NATURAL CAFFEINE / POUCH" },
  { value: String(ACTIVE_INGREDIENT_COUNT), unit: "", label: "ACTIVE INGREDIENTS" },
  { value: "ZERO", unit: "", label: "NICOTINE. TOBACCO. MICROPLASTICS." },
];

function ShopFacts() {
  return (
    <section className={styles.facts} aria-label="Every MOTION can">
      <div className={styles.factsTrack}>
        {[0, 1].map((copy) => (
          <div className={styles.factsGroup} key={copy} aria-hidden={copy === 1 ? true : undefined}>
            {SHOP_FACTS.map((fact) => (
              <div key={fact.value}>
                <strong>{fact.value}{fact.unit && <small>{fact.unit}</small>}</strong>
                <span>{fact.label}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}

export default function ShopExperience({
  initialFlavor,
  initialNow,
  variants,
  sellingPlan,
  goal,
  extras = [],
}: {
  initialFlavor: string;
  initialNow: number;
  variants?: ProductVariant[];
  sellingPlan?: SellingPlan | null;
  goal?: ShopGoal;
  extras?: Product[];
}) {
  const [flavor, setFlavor] = useState(initialFlavor);
  const selected = shopFlavor(flavor);
  const experiment = useBundleExperiment();
  return (
    <div
      className={styles.page}
      style={{ "--shop-accent": selected.color } as CSSProperties}
    >
      <div className={styles.backdrop} aria-hidden="true">
        <ShopLiquid color={selected.color} />
      </div>
      <ShopFacts />
      {goal && <section className={styles.goalIntro} id="your-motion" aria-labelledby="shop-goal-title">
        <div>
          <p className={styles.goalLabel}>Your pick: {goal.label === 'Both' ? 'Focus + energy' : goal.label}</p>
          <h2 id="shop-goal-title">{goal.title}</h2>
          <p className={styles.goalDescription}>{goal.description}</p>
          <p className={styles.sameFormula}>Three flavors. The same formula in every pouch.</p>
        </div>
        <div className={styles.goalOffer}>
          <strong>50% off your first box</strong>
          <span>First-time subscriptions. Savings already included.</span>
          <a href="#choose-flavors">Choose your flavors</a>
          <a className={styles.goalFacts} href="/science#formula">Explore the full formula</a>
        </div>
      </section>}
      <section
        className={styles.productGrid}
        id="buy"
        aria-label="Shop MOTION pouches"
      >
        <FlavorGallery flavor={flavor} />
        <div className={styles.purchasePanel}>
          <h1 className="sr-only">MOTION performance pouches</h1>
          {experiment === "pending" ? <p role="status">Loading your box options…</p> : <BuildABox
            key={experiment}
            initialPack={experiment === "larger" ? 5 : 3}
            bundleVariant={experiment === "off" ? undefined : experiment}
            variants={variants}
            sellingPlan={sellingPlan}
            initialFlavor={initialFlavor}
            initialNow={initialNow}
            presentation="shop"
            onFlavorChange={setFlavor}
          />}
        </div>
      </section>
      <ShopMoreEntries products={extras} variants={variants ?? []} initialNow={initialNow} />
      <section className={styles.details} aria-labelledby="shop-details-title">
        <div>
          <h2 id="shop-details-title">
            Built for
            <br />
            <span>your everyday.</span>
          </h2>
          <p>
            Eight active ingredients. Three distinct flavors. The same MOTION
            formula in every pouch.
          </p>
          <a className={styles.detailLink} href="/science">
            Explore the ingredients
          </a>
        </div>
        <div className={styles.accordions}>
          <details open>
            <summary>
              What’s in every pouch?
              <span aria-hidden="true" />
            </summary>
            <p>
              Guarana seed extract (natural caffeine), green coffee bean extract
              (natural caffeine), Alpha-GPC, L-theanine, citicoline, Panax ginseng,
              Rhodiola rosea, and vitamin B12. {CAFFEINE_SOURCE_NOTE} See the listed amounts
              and label on <a href="/science">What’s inside</a>.
            </p>
          </details>
          <details>
            <summary>
              Made without microplastics
              <span aria-hidden="true" />
            </summary>
            <p>
              Zero microplastics in the finished product, including the pouch
              material. Zero nicotine and zero tobacco, too.
            </p>
          </details>
          <details>
            <summary>
              How do the Cyber Monday offers work?
              <span aria-hidden="true" />
            </summary>
            <p>
              Get 50% off your first subscription box. The savings are already
              included in the price shown above, so there&rsquo;s no code to type.
              Offers apply automatically for all customers. Your monthly renewal price is shown
              before checkout.
            </p>
          </details>
          <details>
            <summary>
              Make your subscription yours
              <span aria-hidden="true" />
            </summary>
            <p>
              Your chosen box is delivered monthly. The first-box and renewal
              prices appear above before checkout. Skip or cancel
              through <a href="/account">your account</a>.
            </p>
          </details>
          <details>
            <summary>
              Questions about your order?
              <span aria-hidden="true" />
            </summary>
            <p>
              Get help with your order, tracking, or subscription.{" "}
              <a href="/faq">Visit the help center</a> or contact{" "}
              <a href="mailto:info@motionbrand.com">info@motionbrand.com</a>
              .
            </p>
          </details>
        </div>
      </section>
    </div>
  );
}

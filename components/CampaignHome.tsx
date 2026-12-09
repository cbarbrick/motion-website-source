"use client";

import Image from "next/image";
import localFont from "next/font/local";
import CampaignClock, { useCampaign } from "./CampaignClock";
import { GIVEAWAY_END, SUBSCRIPTION_ENTRIES_PER_DOLLAR } from "@/lib/campaign";
import { ACTIVE_INGREDIENT_COUNT } from "@/lib/product-facts";
import useCampaignMotion from "./useCampaignMotion";
import { CustomerHelpButton } from "./CustomerHelp";
import ProductSpin from "./ProductSpin";
import MotionFilm from "./MotionFilm";
import MicroplasticsCallout from "./MicroplasticsCallout";
import UrusStage from "./UrusStage";
import FlavorLiquid from "./FlavorLiquid";
import BonusSpotlight from "./BonusSpotlight";
import ShopLink from "./ShopLink";
import HomeAthletes from "./HomeAthletes";

const anton = localFont({
  src: "../public/campaign/anton-regular.ttf",
  variable: "--font-hero-heading",
  weight: "400",
  display: "swap",
});

const flavors = [
  {
    name: "blue raspberry",
    label: "Blue Raspberry",
    title: (
      <>
        blue
        <br />
        raspberry
      </>
    ),
    description:
      "Berry-forward flavor with a bright finish. Your everyday, with a little more edge.",
    image: "/bluerasp-pouch-v3.png",
    theme: "blue",
  },
  {
    name: "mint",
    label: "Mint",
    title: "mint",
    description:
      "Crisp, cool, and easy to come back to. A classic that goes wherever you do.",
    image: "/mint-pouch-v3.png",
    theme: "mint",
  },
  {
    name: "mango",
    label: "Mango",
    title: "mango",
    description:
      "Bright mango. A tropical finish. A little escape, right in your pocket.",
    image: "/mango-pouch-v3.png",
    theme: "mango",
  },
];

export default function CampaignHome({ initialNow }: { initialNow: number }) {
  const { now, live } = useCampaign(initialNow);
  const campaignRef = useCampaignMotion();

  return (
    <div className="me-home" ref={campaignRef}>
      <section
        className="me-hero"
        id="giveaway"
        aria-labelledby="campaign-title"
      >
        <UrusStage />
        <div className={`me-hero-title ${anton.variable}`} data-reveal>
          {live && (
            <p className="me-kicker me-hero-label">
              <span>WIN A CUSTOM</span>{" "}
              <strong>$240K</strong>
            </p>
          )}
          <h1 id="campaign-title" className={live ? "me-auto-title" : undefined}>
            {live ? (
              <>
                <span className="me-auto-make">LAMBORGHINI</span>{" "}
                <span className="me-auto-model">URUS</span>
              </>
            ) : (
              <>
                always
                <br />
                <span>forward.</span>
              </>
            )}
          </h1>
        </div>
        <div className="me-hero-base me-deadline me-hero-shop">
          <ShopLink />
          {live && <>
            <CampaignClock deadline={GIVEAWAY_END} now={now} />
            <a className="me-hero-rules" href="/win/rules">
              No purchase necessary. Official rules
            </a>
          </>}
        </div>
      </section>

      <section className="me-giveaway-details" aria-label="Giveaway details and customer care">
        <div className="me-hero-utilities">
          <CustomerHelpButton mode="entries" />
          <CustomerHelpButton mode="support" />
        </div>
        <div className="me-hero-edition">
          <span>
            {live ? "ONE WINNER. ONE SET OF KEYS." : "THE MOTION COLLECTION"}
          </span>
          <span>
            {live
              ? "ENTRIES CLOSE / 11.12.26"
              : "ZERO NICOTINE. ALWAYS FORWARD."}
          </span>
        </div>
      </section>

      {live && <BonusSpotlight />}

      <section
        className="me-collection"
        id="flavors"
        aria-labelledby="flavor-title"
      >
        <div className="me-collection-heading" data-reveal>
          <h2 id="flavor-title">
            <span>three flavors,</span> <span>one motion</span>
          </h2>
        </div>
        <div className="me-flavor-flow">
          <FlavorLiquid />
          {flavors.map((flavor) => (
            <article
              className={`me-flavor me-${flavor.theme}`}
              id={`flavor-${flavor.theme}`}
              key={flavor.theme}
              aria-labelledby={`title-${flavor.theme}`}
            >
              <div className="me-flavor-copy" data-reveal>
                <h3 id={`title-${flavor.theme}`}>{flavor.title}</h3>
                <p>{flavor.description}</p>
                <ShopLink className="me-flavor-shop" initialFlavor={flavor.label}>
                  Shop {flavor.label}
                </ShopLink>
              </div>
              <ProductSpin label={flavor.label} theme={flavor.theme} image={flavor.image} />
            </article>
          ))}
        </div>
      </section>

      <MicroplasticsCallout />

      <section className="me-formula me-pad" id="formula" aria-labelledby="formula-title">
        <div data-reveal>
          <h2 id="formula-title">
            Made for
            <br />
            your everyday.
          </h2>
          <a className="me-link" href="/science">
            Explore the formula
          </a>
        </div>
        <div className="me-specs" data-reveal>
          <dl className="me-specs-list">
            <div>
              <dt>Active<br />ingredients</dt>
              <dd>{ACTIVE_INGREDIENT_COUNT}</dd>
            </div>
            <div>
              <dt>Natural caffeine<br />per pouch</dt>
              <dd>40<small>mg</small></dd>
            </div>
            <div>
              <dt>Nicotine<br />or tobacco</dt>
              <dd>0</dd>
            </div>
          </dl>
        </div>
      </section>

      <MotionFilm />

      <HomeAthletes />

      <section className="me-community me-pad" id="movement" aria-labelledby="community-title">
        <div className="me-social-head" data-reveal>
          <div>
            <h2 id="community-title">
              <a href="https://www.instagram.com/motionpouches/" target="_blank" rel="noopener noreferrer">
                <span>@</span>MOTIONPOUCHES
              </a>
            </h2>
            <p>The people. The places. Always in MOTION.</p>
          </div>
          <a
            className="me-social-follow"
            href="https://www.instagram.com/motionpouches/"
            target="_blank"
            rel="noopener noreferrer"
          >
            Follow on Instagram
          </a>
        </div>
        <div className="me-social-grid">
          {[
            {
              src: "/campaign/social-mango.webp",
              alt: "SteveWillDoIt with MOTION Mango pouches",
              caption: "GOOD TASTE. GREAT COMPANY.",
              detail: "Mango goes wherever the day takes you.",
              width: 1080,
              height: 1350,
            },
            {
              src: "/campaign/steve-urus-las-vegas.jpg",
              alt: "SteveWillDoIt stepping out of the MOTION Lamborghini Urus in Las Vegas",
              caption: "MAKE AN ENTRANCE.",
              detail: "SteveWillDoIt. The MOTION Urus. Las Vegas.",
              width: 1365,
              height: 2048,
            },
            {
              src: "/campaign/social-helicopter.jpg",
              alt: "A black helicopter marked Always Forward on the tarmac",
              caption: "ALWAYS FORWARD.",
              detail: "Keep your next move in sight.",
              width: 1276,
              height: 718,
            },
            {
              src: "/campaign/social-kai.webp",
              alt: "Kai Kamaka III joins Team MOTION",
              caption: "BUILT FOR THE NEXT ROUND.",
              detail: "Kai Kamaka III. Team MOTION.",
              width: 1402,
              height: 1753,
            },
            {
              src: "/ambassadors/brendan-allen.webp",
              alt: "Brendan Allen holding MOTION pouches in the All In campaign artwork",
              caption: "ALL IN. EVERY ROUND.",
              detail: "Brendan Allen. Team MOTION.",
              width: 1080,
              height: 1350,
            },
            {
              src: "/campaign/social-jet.webp",
              alt: "The MOTION lifestyle aboard a private jet",
              caption: "A DIFFERENT POINT OF VIEW.",
              detail: "Altitude changes. Attitude doesn’t.",
              width: 1600,
              height: 2002,
            },
            {
              src: "/campaign/social-product.jpg",
              alt: "A gloved hand holding MOTION Mint pouches beneath the words Conditions don’t improve, you do",
              caption: "YOU SET THE PACE.",
              detail: "MOTION Mint. Ready when you are.",
              width: 1350,
              height: 1688,
            },
            {
              src: "/campaign/social-team.jpg",
              alt: "MOTION campaign portrait with the words Everybody talks until you make it",
              caption: "LET YOUR WORK TALK.",
              detail: "Everybody talks. Keep moving.",
              width: 1350,
              height: 1688,
            },
          ].map((item) => (
            <a
              className={`me-social-card${item.width > item.height ? " me-social-card--wide" : ""}`}
              href="https://www.instagram.com/motionpouches/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${item.alt}. Visit @motionpouches on Instagram (opens in a new tab)`}
              key={item.src}
              data-reveal
            >
              <Image
                src={item.src}
                alt={item.alt}
                width={item.width}
                height={item.height}
                sizes="(max-width: 600px) 90vw, (max-width: 1000px) 45vw, 30vw"
              />
              <span className="me-social-icon" aria-hidden="true">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <rect x="3" y="3" width="18" height="18" rx="5" />
                  <circle cx="12" cy="12" r="4" />
                  <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
                </svg>
              </span>
              <span className="me-social-overlay" aria-hidden="true">
                <strong>{item.caption}</strong>
                <span>{item.detail}</span>
                <span className="me-social-visit">Explore @motionpouches</span>
              </span>
            </a>
          ))}
        </div>
      </section>

      <section className="me-faq me-pad" id="faq">
        <div data-reveal>
          <h2>
            Good
            <br />
            questions.
          </h2>
          <a className="me-link" href="/faq">
            All the answers
          </a>
        </div>
        <div className="me-faq-list" data-reveal>
          <details>
            <summary>
              Does MOTION contain microplastics?<span>+</span>
            </summary>
            <p>
              No. MOTION contains zero microplastics. That includes the formula
              and the pouch material itself.
            </p>
          </details>
          <details>
            <summary>
              How do the {SUBSCRIPTION_ENTRIES_PER_DOLLAR} entries per $1 work?<span>+</span>
            </summary>
            <p>
              Eligible MOTION pouch subscriptions receive {SUBSCRIPTION_ENTRIES_PER_DOLLAR} entries per
              whole dollar of eligible spend, after
              discounts and before tax and shipping. Once you have subscribed, capsules and merch, including one-time purchases, earn {SUBSCRIPTION_ENTRIES_PER_DOLLAR} entries per whole $1. Use the same email as your subscription at checkout. Complete all requirements
              in the <a href="/win">giveaway checklist</a>.
            </p>
          </details>
          <details>
            <summary>
              Can I enter without buying anything?<span>+</span>
            </summary>
            <p>
              Yes. No purchase is necessary. Free mail-in entry is available. See the{" "}
              <a href="/win/rules#mail">Official Rules</a> for the address,
              required information, postmark dates, and how to mark your
              envelope.
            </p>
          </details>
          <details>
            <summary>
              Can I mix flavors in my subscription?<span>+</span>
            </summary>
            <p>
              Build your box with Blue Raspberry, Mint, and Mango. Your
              subscription ships monthly, and you can manage, skip, or cancel
              through <a href="/account">your account</a>. Review the recurring
              price before checkout.
            </p>
          </details>
          <details>
            <summary>
              When does the giveaway end?<span>+</span>
            </summary>
            <p>
              November 12, 2026 at 11:59:59 p.m. Eastern. See the{" "}
              <a href="/win/rules">Official Rules</a> for eligibility, entry
              deadlines, prize details, and winner selection.
            </p>
          </details>
          <details>
            <summary>
              Need a hand with an order?<span>+</span>
            </summary>
            <p>
              Email{" "}
              <a href="mailto:info@motionbrand.com">info@motionbrand.com</a>{" "}
              with your order number and what you need help with. You can also{" "}
              <a href="/account">visit your account</a> to manage your
              subscription.
            </p>
          </details>
        </div>
      </section>
      <section className="me-final">
        <a href="/shop">
          Find your motion.
        </a>
        <span>ZERO NICOTINE. ALWAYS FORWARD.</span>
      </section>
    </div>
  );
}

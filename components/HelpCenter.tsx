"use client";

import { SUBSCRIPTION_ENTRIES_PER_DOLLAR } from "@/lib/campaign";
import { useState } from "react";
import { CustomerHelpButton } from "./CustomerHelp";
import styles from "./Interior.module.css";
import { PRODUCT_USAGE } from "@/lib/product-usage";
import { DAMAGED_ORDER_INSTRUCTIONS, RETURN_POLICY_FAQ, RETURN_POLICY_URL, WRONG_ORDER_INSTRUCTIONS } from "@/lib/return-policy";

const categories = [
  "All questions",
  "The product",
  "Orders & shipping",
  "Subscriptions",
  "The giveaway",
  "Returns & contact",
];
const questions = [
  {
    category: "The product",
    question: "What is MOTION?",
    answer:
      "MOTION is a nicotine-free and tobacco-free pouch with eight active ingredients. Each can contains 20 pouches, with 40mg of natural caffeine per pouch.",
    href: "/science",
    link: "Explore what’s inside",
  },
  {
    category: "The product",
    question: "What’s in the formula?",
    answer:
      "Guarana seed extract (natural caffeine), green coffee bean extract (natural caffeine), Alpha-GPC, L-Theanine, Citicoline, Panax ginseng extract, Rhodiola rosea extract, and Vitamin B12. The two extracts provide 40mg of natural caffeine per pouch combined. See the listed amounts on our ingredients page.",
    href: "/science#formula",
    link: "View the Supplement Facts",
  },
  {
    category: "The product",
    question: "Does MOTION contain nicotine, tobacco, or microplastics?",
    answer:
      "No. MOTION contains zero nicotine, zero tobacco, and zero microplastics. The microplastics claim includes the formula and the pouch material itself.",
  },
  {
    category: "The product",
    question: "How much caffeine is in a pouch?",
    answer:
      "40mg per pouch combined from guarana seed extract and green coffee bean extract, both sources of natural caffeine. MOTION contains caffeine; follow the directions and warnings on your can.",
    href: "/science#label",
    link: "Read the product label",
  },
  {
    category: "The product",
    question: "How do I use it?",
    answer:
      PRODUCT_USAGE,
    href: "/science#label",
    link: "See the label",
  },
  {
    category: "The product",
    question: "What flavors can I choose?",
    answer:
      "Blue Raspberry, Mint, and Mango. Build your box with the flavors you want.",
    href: "/shop",
    link: "Shop the flavors",
  },
  {
    category: "Orders & shipping",
    question: "Where is my package?",
    answer:
      "Open the tracking link in your shipping confirmation email for the carrier’s latest update. If you need help finding your order, contact us with your checkout email and order number.",
    href: "/account",
    link: "Open my account",
  },
  {
    category: "Orders & shipping",
    question: "How much is shipping, and where can I ship?",
    answer:
      "Enter your delivery address at checkout to see the available shipping options and final cost before placing your order. If your address isn’t accepted, contact the team for help.",
  },
  {
    category: "Orders & shipping",
    question: "Can I change my address or order?",
    answer:
      "Contact the team as soon as possible with your order number and the change you need. We’ll check whether your order can still be updated before it ships.",
    href: "mailto:info@motionbrand.com",
    link: "Email the team",
  },
  {
    category: "Orders & shipping",
    question: "My order is wrong or missing an item. What now?",
    answer:
      WRONG_ORDER_INSTRUCTIONS,
    href: "mailto:info@motionbrand.com",
    link: "Get order help",
  },
  {
    category: "Orders & shipping",
    question: "My order arrived damaged. What now?",
    answer: DAMAGED_ORDER_INSTRUCTIONS,
    href: "mailto:info@motionbrand.com",
    link: "Report damage",
  },
  {
    category: "Subscriptions",
    question: "How do I manage or cancel my subscription?",
    answer:
      "Open Manage or cancel subscription and enter your checkout email in our secure subscription portal. Enter the four-digit code sent to your email, choose your subscription, then select Cancel subscription and confirm. Cancellation stops future renewals; it does not automatically cancel or refund an order already processed. If you can’t access your subscription or find the cancel option, contact info@motionbrand.com for help.",
    href: "/account",
    link: "Manage or cancel subscription",
  },
  {
    category: "Subscriptions",
    question: "Can I switch flavors or skip a delivery?",
    answer:
      "Yes. Open your account to update your next delivery. You can change flavors or quantities, reschedule, or skip an upcoming order before it processes.",
    href: "/account",
    link: "Update my next box",
  },
  {
    category: "Subscriptions",
    question: "What will my next box cost?",
    answer:
      "Your subscription details show your next order and renewal price. First-order promotions may differ from the recurring price. Review your subscription in your account for the amount and upcoming date.",
    href: "/account",
    link: "View my subscription",
  },
  {
    category: "The giveaway",
    question: "When does the Lamborghini Urus giveaway end?",
    answer:
      `Entries close on November 12, 2026 at 11:59 p.m. Eastern time. Pouch subscriptions earn ${SUBSCRIPTION_ENTRIES_PER_DOLLAR} entries per whole $1 spent, after discounts and before tax and shipping. Products bought with or after a paid subscription, including one-time pouches, capsules and merch, contribute an estimated ${SUBSCRIPTION_ENTRIES_PER_DOLLAR} entries per whole $1. Use the same email as your subscription at checkout.`,
    href: "/win",
    link: "Visit the giveaway",
  },
  {
    category: "The giveaway",
    question: "How do I check my entries?",
    answer:
      "Use Check entries and verify the email you used for the giveaway or your order with a one-time code. You can then see your recorded ViralSweep entries and estimated odds. For missing entries, contact the team with your order number.",
  },
  {
    category: "The giveaway",
    question: "Do I need to buy something to enter?",
    answer:
      "No purchase is necessary. Free mail-in entry is available. Follow the Official Rules for the card details, envelope notation, and deadlines.",
    href: "/win/rules#mail",
    link: "Free mail-in entry instructions",
  },
  {
    category: "The giveaway",
    question: "Does checking off my checklist submit an entry?",
    answer:
      "No. The checklist only saves your progress on your device. It does not submit, verify, or award entries. Follow all entry requirements in the Official Rules.",
    href: "/win/rules",
    link: "Read the Official Rules",
  },
  {
    category: "The giveaway",
    question: "Do one-time orders receive giveaway entries?",
    answer:
      `Products bought with or after a paid subscription, including one-time pouches, capsules and merch, contribute an estimated ${SUBSCRIPTION_ENTRIES_PER_DOLLAR} entries per whole $1. Use the same email as your subscription at checkout. Free mail-in entry is available.`,
    href: "/win/rules",
    link: "Review entry methods",
  },
  {
    category: "Returns & contact",
    question: "What is your return policy?",
    answer: RETURN_POLICY_FAQ,
    href: RETURN_POLICY_URL,
    link: "Read the return policy",
  },
  {
    category: "Returns & contact",
    question: "Can I speak with someone on the team?",
    answer:
      "Yes. Use Customer support, choose Contact the team, and submit your details. The team will reply by email. You can also email info@motionbrand.com directly.",
    href: "mailto:info@motionbrand.com",
    link: "Email MOTION",
  },
  {
    category: "Returns & contact",
    question: "Do you work with stores and creators?",
    answer:
      "Visit Wholesale to learn about stocking MOTION, or the Affiliates page for creator partnerships.",
    href: "/wholesale",
    link: "Wholesale inquiries",
    secondHref: "/affiliates",
    secondLink: "Creator partnerships",
  },
];

export default function HelpCenter() {
  const [category, setCategory] = useState(categories[0]);
  const [query, setQuery] = useState("");
  const search = query.trim().toLowerCase();
  const matches = questions.filter(
    (item) =>
      (category === categories[0] || item.category === category) &&
      (!search ||
        `${item.question} ${item.answer} ${item.category}`
          .toLowerCase()
          .includes(search)),
  );
  return (
    <div className={styles.page}>
      <section className={`${styles.helpHero} ${styles.container}`}>
        <div>
          <h1>Good to <span>know.</span></h1>
        </div>
      </section>
      <div
        className={`${styles.quickHelp} ${styles.container}`}
        aria-label="Quick help"
      >
        <div>
          <CustomerHelpButton mode="entries" className={styles.quickButton} />
        </div>
        <div>
          <a href="/account">Manage or cancel subscription</a>
        </div>
        <div>
          <CustomerHelpButton mode="support" className={styles.quickButton} />
        </div>
      </div>

      <section
        className={`${styles.helpContent} ${styles.container}`}
        id="faqs"
        aria-labelledby="faq-title"
      >
        <aside className={styles.helpSidebar}>
          <div
            className={styles.categoryList}
            aria-label="Filter questions by topic"
          >
            {categories.map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={category === item}
                onClick={() => setCategory(item)}
              >
                {item}
                <span>
                  {item === categories[0]
                    ? questions.length
                    : questions.filter((q) => q.category === item).length}
                </span>
              </button>
            ))}
          </div>
          <p className={styles.sidebarNote}>
            Still need a hand?
            <br />
            <a href="#contact">Talk to the MOTION team.</a>
          </p>
        </aside>
        <div className={styles.faqMain}>
          <label className={styles.searchBox}>
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <circle cx="10.5" cy="10.5" r="6.5" />
              <path d="m16 16 5 5" />
            </svg>
            <span className="sr-only">Search questions</span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search orders, ingredients, entries…"
            />
          </label>
          <div className={styles.faqHeading}>
            <h2 id="faq-title">{category}</h2>
            <p role="status">
              {matches.length} {matches.length === 1 ? "answer" : "answers"}
            </p>
          </div>
          <div>
            {matches.map((item) => (
              <details className={styles.faqItem} key={item.question}>
                <summary>
                  {item.question}
                  <span className={styles.plus} aria-hidden="true" />
                </summary>
                <div>
                  <p>{item.answer}</p>
                  {item.href && (
                    <a className={styles.textLink} href={item.href}>
                      {item.link}
                    </a>
                  )}
                  {item.secondHref && (
                    <a className={styles.textLink} href={item.secondHref}>
                      {item.secondLink}
                    </a>
                  )}
                </div>
              </details>
            ))}
          </div>
          {matches.length === 0 && (
            <div className={styles.noResults}>
              <h3>No match yet.</h3>
              <p>Try a different phrase or search across all topics.</p>
              <button
                type="button"
                className={styles.outlineButton}
                onClick={() => {
                  setQuery("");
                  setCategory(categories[0]);
                }}
              >
                Show all questions
              </button>
            </div>
          )}
        </div>
      </section>
      <section
        className={`${styles.contactSection} ${styles.container}`}
        id="contact"
      >
        <div>
          <h2>
            Let’s get
            <br />
            <span>it sorted.</span>
          </h2>
          <p>
            Send us your order number and a few details.
            <br />
            We’ll know where to start.
          </p>
        </div>
        <div className={styles.contactOptions}>
          <a className={styles.emailLink} href="mailto:info@motionbrand.com">
            info@motionbrand.com
          </a>
          <CustomerHelpButton
            mode="support"
            className={styles.primarySupport}
          />
          <p>
            Choose your topic and send the details our team needs.
            They’ll reply to your email.
          </p>
          <a
            className={styles.textLink}
            href="https://www.instagram.com/motionpouches/"
            target="_blank"
            rel="noopener noreferrer"
          >
            @motionpouches
          </a>
        </div>
      </section>
    </div>
  );
}

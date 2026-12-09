"use client";

import { ENTRY_MULTIPLIER, ORIGINAL_ENTRIES_PER_DOLLAR, SUBSCRIPTION_ENTRIES_PER_DOLLAR } from "@/lib/campaign";
import { useSyncExternalStore } from "react";
import Link from "next/link";
import { useCampaign } from "./CampaignClock";
import WinGiveawayHero from "./WinGiveawayHero";
import styles from "./Interior.module.css";

const steps = [
  {
    title: "Choose your MOTION.",
    detail:
      `Start a MOTION subscription. Products bought with or after your paid subscription contribute an estimated ${SUBSCRIPTION_ENTRIES_PER_DOLLAR} entries per whole $1 too, including one-time purchases. Use the same email for checkout and every entry step.`,
    link: "/shop",
    label: "Shop pouches",
  },
  {
    title: "Get on Steve’s list.",
    detail:
      "Sign up at SteveWillDoIt with your email and phone number. Use the email from your subscription order.",
    link: "https://www.stevewilldoit.com",
    label: "Open signup",
  },
  {
    title: "Follow @motionpouches.",
    detail: "Follow MOTION on Instagram for the latest from the brand.",
    link: "https://www.instagram.com/motionpouches/",
    label: "Follow MOTION",
  },
  {
    title: "Follow @Davidleesaylor.",
    detail: "Follow David Lee Saylor on Instagram.",
    link: "https://www.instagram.com/Davidleesaylor/",
    label: "Follow David",
  },
  {
    title: "Follow @Stevewilldoit.",
    detail:
      "Follow SteveWillDoIt on Instagram to complete the required follow steps.",
    link: "https://www.instagram.com/Stevewilldoit/",
    label: "Follow Steve",
  },
];

const CHECKLIST_KEY = "motion_urus_checklist";
const EMPTY_CHECKLIST = JSON.stringify(Array(steps.length).fill(false));
let deviceChecklist = EMPTY_CHECKLIST;
function readChecklist() {
  try {
    const raw = localStorage.getItem(CHECKLIST_KEY);
    const value = JSON.parse(raw ?? "null");
    if (
      Array.isArray(value) &&
      value.length === steps.length &&
      value.every((item) => typeof item === "boolean")
    )
      return raw!;
  } catch {
    /* Optional device storage. */
  }
  return deviceChecklist;
}
function subscribeChecklist(update: () => void) {
  window.addEventListener("storage", update);
  window.addEventListener("motion:checklist-updated", update);
  return () => {
    window.removeEventListener("storage", update);
    window.removeEventListener("motion:checklist-updated", update);
  };
}
const serverChecklist = () => EMPTY_CHECKLIST;
function saveChecklist(value: boolean[]) {
  deviceChecklist = JSON.stringify(value);
  try {
    localStorage.setItem(CHECKLIST_KEY, deviceChecklist);
  } catch {
    /* Keep the current visit working without storage. */
  }
  window.dispatchEvent(new Event("motion:checklist-updated"));
}

export default function GiveawayDetails({
  initialNow,
}: {
  initialNow: number;
}) {
  const { now, live } = useCampaign(initialNow);
  const checklist = useSyncExternalStore(
    subscribeChecklist,
    readChecklist,
    serverChecklist,
  );
  const done: boolean[] = JSON.parse(checklist);
  function toggle(index: number) {
    const next = done.map((value, i) => (i === index ? !value : value));
    saveChecklist(next);
  }
  const completed = done.filter(Boolean).length;

  return (
    <div className={styles.page}>
      <WinGiveawayHero live={live} now={now} />

      {live && (
        <section
        className={`${styles.offer} ${styles.container}`}
          id="entry-offer"
          aria-labelledby="bonus-title"
        >
          <h2 className={styles.offerHeadline} id="bonus-title">
            <span className={styles.offerNumber}>{SUBSCRIPTION_ENTRIES_PER_DOLLAR}</span>{" "}
            <span className={styles.offerWords}>Entries<br />per $1.</span>
          </h2>
          <div className={styles.offerAction}>
            <div className={styles.offerCopy}>
              <p className={styles.offerStatement}>{ENTRY_MULTIPLIER}X ENTRIES. Make every eligible dollar count.</p>
              <p className={styles.offerTerms}>
                {SUBSCRIPTION_ENTRIES_PER_DOLLAR} entries per whole $1 of eligible pouch subscription spend, {ENTRY_MULTIPLIER} times the original {ORIGINAL_ENTRIES_PER_DOLLAR} entries per $1. After discounts. Before tax and shipping.
              </p>
            </div>
            <a className={styles.offerButton} href="/shop">
              <span>Shop MOTION</span>
            </a>
          </div>
          <p className={styles.offerTerms}>Products bought with or after your paid subscription, including one-time pouches, capsules and merch, contribute an estimated {SUBSCRIPTION_ENTRIES_PER_DOLLAR} entries per whole $1. Use the same email as your subscription at checkout.</p>
          <nav className={styles.entryProducts} aria-label="Eligible giveaway products">
            <Link href="/shop">Pouch subscriptions</Link>
            <Link href="/capsules">Shop capsules</Link>
            <Link href="/swag">Shop merch</Link>
          </nav>
          <p className={styles.offerLegal}>
            No purchase necessary. A purchase will not improve your chances of
            winning. Free mail-in entry is available. <a href="/win/rules#mail">See free entry instructions.</a>
          </p>
        </section>
      )}

      <section
        className={`${styles.checklist} ${styles.container}`}
        id="checklist"
        aria-labelledby="checklist-title"
      >
        <div className={styles.sectionIntro}>
          <div>
            <p className={styles.eyebrow}>Your purchase entry checklist</p>
            <h2 id="checklist-title">
              Make it
              <br />
              <span>happen.</span>
            </h2>
            <p>All your entry steps, in one place.</p>
          </div>
          <div className={styles.progress}>
            <p role="status">
              {completed} of {steps.length} marked complete
            </p>
            <progress
              value={completed}
              max={steps.length}
              aria-label="Entry checklist completion"
            />
            <small>
              Saved on this device. Marking a step does not submit, verify, or
              award an entry.
            </small>
          </div>
        </div>
        <div className={styles.checkRows}>
          {steps.map((step, index) => (
            <article
              className={styles.checkRow}
              data-done={done[index]}
              key={step.title}
            >
              <label className={styles.checkControl}>
                <input
                  type="checkbox"
                  checked={done[index]}
                  onChange={() => toggle(index)}
                  aria-label={`Mark complete: ${step.title}`}
                />
                <span aria-hidden="true" />
              </label>
              <div>
                <h3>{step.title}</h3>
                <p>{step.detail}</p>
                {index === 0 && live && (
                  <strong>
                    Complete the requirements for your eligible purchase.
                  </strong>
                )}
              </div>
              <a
                className={styles.outlineButton}
                href={step.link}
                {...(step.link.startsWith("https")
                  ? { target: "_blank", rel: "noopener noreferrer" }
                  : {})}
              >
                {step.label}
              </a>
            </article>
          ))}
        </div>
        <p className={styles.note}>
          Eligibility and verification follow the{" "}
          <a href="/win/rules">Official Rules</a>. This checklist is for the
          purchase entry method. You can also{" "}
          <a href="/win/rules#mail">enter without a purchase</a>.
        </p>
      </section>

      <section className={`${styles.mailSection} ${styles.container}`}>
        <div>
          <p className={styles.eyebrow}>No purchase necessary</p>
          <h2>
            Same prize.
            <br />
            <span>Another way in.</span>
          </h2>
        </div>
        <div>
          <p>
            Enter by mail without making a purchase. Follow the Official Rules
            for mail-in entry values and requirements.
          </p>
          <p>
            Check the required card details, envelope notation, postmark dates,
            and receipt deadline before sending.
          </p>
          <a className={styles.outlineButton} href="/win/rules#mail">
            Free entry instructions
          </a>
        </div>
      </section>
      <div className={`${styles.finePrint} ${styles.container}`}>
        No purchase necessary. A purchase will not improve your chances of
        winning. Open to eligible legal residents of the 50 U.S. states and
        D.C., 18+ or age of majority. Void where prohibited. Giveaway ends
        November 12, 2026. Approximate retail value: $240,000. See the{" "}
        <a href="/win/rules">Official Rules</a> for entry methods, eligibility,
        prize conditions, odds, and winner selection.
      </div>
    </div>
  );
}

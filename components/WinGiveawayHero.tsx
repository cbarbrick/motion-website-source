"use client";

import Image from "next/image";
import CampaignClock from "./CampaignClock";
import { GIVEAWAY_END } from "@/lib/campaign";
import styles from "./WinGiveawayHero.module.css";

export default function WinGiveawayHero({ live, now }: { live: boolean; now: number }) {
  return (
    <section className={styles.hero} aria-labelledby="win-urus-title">
      <div className={styles.heading}>
        <p className={styles.kicker}>WIN A <strong>$240K</strong> CUSTOM</p>
        <h1 className={styles.title} id="win-urus-title">
          <span>LAMBORGHINI</span>
          <strong>URUS<span className={styles.period}>.</span></strong>
        </h1>
      </div>

      <figure className={styles.feature}>
        <div className={styles.photo}>
          <Image src="/campaign/steve-urus-las-vegas.jpg"
            alt="SteveWillDoIt beside the open door of the MOTION Lamborghini Urus in Las Vegas"
            width={1365} height={2048} loading="eager" fetchPriority="high"
            sizes="(max-width: 760px) calc(100vw - 48px), (max-width: 1920px) 46vw, 880px" />
        </div>
      </figure>

      <div className={styles.entry}>
        <a className={styles.enterButton} href={live ? "#checklist" : "/shop"}>
          <span>{live ? "ENTER THE GIVEAWAY" : "EXPLORE MOTION"}</span>
        </a>
        <div className={styles.urgency}>
          <p className={styles.hurry}>{live ? "HURRY, YOU ONLY HAVE" : "THE ENTRY PERIOD HAS CLOSED"}</p>
          <CampaignClock deadline={GIVEAWAY_END} now={now} />
          <p className={styles.winLine}>{live ? "TO ENTER TO WIN A" : "THE MOTION GIVEAWAY"}<br /><strong>LAMBORGHINI URUS.</strong></p>
          <p className={styles.endDate}>Ends November 12, 2026 · 11:59 p.m. ET</p>
        </div>
        <p className={styles.legal}>No purchase necessary. <a href="/win/rules#mail">Free entry</a> · <a href="/win/rules">Official rules</a></p>
      </div>
    </section>
  );
}

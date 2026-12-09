"use client";
import { athleteLandingPath } from '@/lib/athlete-landings';

import { memo } from "react";
import Image from "next/image";
import Link from "next/link";
import type { CampaignLink } from "./CampaignSite";
import { HOME_ATHLETES } from "@/lib/black-friday/home-athletes";
import AthleteLogoBanner, { AthleteAffiliation } from "./AthleteAffiliations";
import styles from "./HomeAthletes.module.css";

function HomeAthletes({ link }: { link: CampaignLink }) {
  return <section className={styles.section} id="team-motion" aria-labelledby="home-athletes-title">
    <div className={styles.heading} data-reveal>
      <div>
        <p className={styles.eyebrow}>TEAM MOTION</p>
        <h2 id="home-athletes-title">TRUSTED BY ATHLETES<br /><span>&amp; DRIVEN PROFESSIONALS.</span></h2>
      </div>
      <Link className={styles.teamLink} href={link('/athletes')}>Meet the team</Link>
    </div>

    <AthleteLogoBanner />

    <div className={styles.grid} role="region" aria-label="Team MOTION athletes" tabIndex={0}>
      {HOME_ATHLETES.map(athlete => <article className={styles.card} key={athlete.slug} data-reveal>
          <a className={styles.portrait} href={athleteLandingPath(athlete.slug)}
            aria-label={`Meet ${athlete.name} and shop MOTION`}>
            <Image src={athlete.image} alt={athlete.alt} fill
              sizes="(max-width: 600px) 70vw, (max-width: 1000px) 40vw, (max-width: 1680px) 21vw, 350px"
              style={{ objectPosition: athlete.position }} />
          </a>
          <div className={styles.cardCopy}>
            <AthleteAffiliation id={athlete.affiliation} />
            <h3><a href={athleteLandingPath(athlete.slug)}>{athlete.name}</a></h3>
            <p className={styles.discipline}>{athlete.discipline}</p>
            <a className={styles.instagram} href={`https://www.instagram.com/${athlete.instagram}/`} target="_blank" rel="noopener noreferrer">
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r=".75" fill="currentColor" stroke="none" /></svg>
              @{athlete.instagram}
            </a>
          </div>
        </article>)}
    </div>

  </section>;
}

// The campaign clock updates every second; this section has no clock dependency.
export default memo(HomeAthletes);

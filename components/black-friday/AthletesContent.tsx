import { athleteLandingPath } from '@/lib/athlete-landings';
import Image from "next/image";
import ShopLiquid from "./ShopLiquid";
import AthleteLogoBanner, { AthleteAffiliation } from "./AthleteAffiliations";
import { ATHLETES, AFFILIATE_APPLY_URL, AFFILIATE_LOGIN_URL } from "@/lib/black-friday/community";
import s from "./AthletesContent.module.css";

export default function AthletesContent() {
  const featured = ATHLETES[0];
  const coFeatured = ATHLETES[2];
  return <div className={s.page}>
    <div className={s.backdrop}><ShopLiquid color="#00befe" className={s.liquid} /></div>
    <section className={s.hero} aria-labelledby="athletes-title">
      <div className={s.heroPhotos}>
        <div className={s.heroChristine}>
          <Image src={coFeatured.heroImage} alt={coFeatured.heroAlt} fill sizes="(max-width: 600px) 50vw, (max-width: 1680px) 29vw, 481px" loading="eager" style={{ objectPosition: coFeatured.position }} />
        </div>
        <div className={s.heroTommy}>
          <Image src={featured.heroImage} alt={featured.heroAlt} fill sizes="(max-width: 600px) 59vw, (max-width: 1501px) 35vw, 512px" preload style={{ objectPosition: featured.position }} />
        </div>
      </div>
      <div className={s.heroCopy}>
        <h1 id="athletes-title">MEET OUR<br /><span>ATHLETES.</span></h1>
        <p className={s.intro}>In the cage. On the trails. On the track. Always forward.<br />This is Team MOTION.</p>
      </div>
    </section>

    <section className={s.roster} id="the-team" aria-labelledby="team-heading">
      <AthleteLogoBanner />
      <div className={s.sectionHeading}>
        <div><h2 id="team-heading">ALL IN.<br /><span>ALWAYS FORWARD.</span></h2></div>
        <a className={s.teamInstagram} href="https://www.instagram.com/motionpouches/" target="_blank" rel="noopener noreferrer">Follow @motionpouches</a>
      </div>
      <div className={s.grid}>
        {ATHLETES.map((athlete) => <article className={s.athlete} id={athlete.slug} key={athlete.slug}>
          <a className={s.portrait} href={athleteLandingPath(athlete.slug)} aria-label={`Meet ${athlete.name} and shop MOTION`}>
            <Image src={athlete.image} alt={athlete.alt} fill sizes="(max-width: 600px) 90vw, (max-width: 900px) 43vw, (max-width: 1500px) 28vw, 430px" style={{ objectPosition: athlete.position }} />
          </a>
          <div className={s.cardCopy}>
            <AthleteAffiliation id={athlete.affiliation} />
            <p className={s.discipline}>{athlete.discipline}</p>
            <h3><a href={athleteLandingPath(athlete.slug)}>{athlete.name}</a></h3>
            {athlete.nickname && <p className={s.nickname}>{athlete.nickname}</p>}
            <p className={s.bio}>{athlete.bio}</p>
            <a className={s.instagram} href={`https://www.instagram.com/${athlete.instagram}/`} target="_blank" rel="noopener noreferrer" aria-label={`${athlete.name} on Instagram (opens in a new tab)`}>
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r=".75" fill="currentColor" stroke="none" /></svg>
              @{athlete.instagram}
            </a>
          </div>
        </article>)}
      </div>
    </section>

    <section className={s.join} id="join-motion" aria-labelledby="join-title">
      <h2 id="join-title">THINK YOU HAVE<br />WHAT IT <span>TAKES?</span></h2>
      <p>Athlete. Creator. Your own kind of driven.<br />Share your MOTION and earn on qualifying referrals.</p>
      <a className={s.apply} href={AFFILIATE_APPLY_URL}>Apply here</a>
      <a className={s.signIn} href={AFFILIATE_LOGIN_URL}>Already an affiliate? Sign in</a>
      <a className={s.programLink} href="https://www.motionpouches.com/affiliates">Explore the program</a>
    </section>
  </div>;
}

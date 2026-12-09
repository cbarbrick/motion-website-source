import Image from "next/image";
import { ATHLETE_AFFILIATIONS, type AthleteAffiliationId } from "@/lib/athlete-affiliations";
import styles from "./AthleteAffiliations.module.css";

const repeatedAffiliations = [...ATHLETE_AFFILIATIONS, ...ATHLETE_AFFILIATIONS];

export function AthleteAffiliation({ id }: { id: AthleteAffiliationId | null }) {
  const affiliation = ATHLETE_AFFILIATIONS.find(item => item.id === id);
  return <div className={styles.badge}>
    {affiliation ? <Image src={affiliation.image} alt={affiliation.name} width={affiliation.width} height={affiliation.height} data-brand={affiliation.id} />
      : <span>ULTRARUNNING</span>}
  </div>;
}

export default function AthleteLogoBanner() {
  return <div className={styles.strip}>
    <span className={styles.srOnly}>Our featured athletes compete in {ATHLETE_AFFILIATIONS.map(item => item.name).join(", ")}.</span>
    <div className={styles.marquee} aria-hidden="true">
      <div className={styles.track}>
        {[0, 1].map(copy => <div className={styles.logoGroup} key={copy}>
          {repeatedAffiliations.map((affiliation, index) => <div className={styles.logo} key={`${affiliation.id}-${index}`} data-repeat={index >= ATHLETE_AFFILIATIONS.length}>
            <Image src={affiliation.image} alt="" width={affiliation.width} height={affiliation.height} data-brand={affiliation.id} loading="eager" />
          </div>)}
        </div>)}
      </div>
    </div>
  </div>;
}

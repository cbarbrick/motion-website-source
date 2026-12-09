import { pageMetadata } from '@/lib/site';
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import ProductSpin from "@/components/ProductSpin";
import { CustomerHelpButton } from "@/components/CustomerHelp";
import { ACTIVE_INGREDIENT_COUNT, CAFFEINE_PER_POUCH_MG, CAFFEINE_SOURCE_NOTE, productFacts } from "@/lib/product-facts";
import { CAN_BACK_ARTWORK } from "@/lib/brand";
import { PRODUCT_USAGE } from "@/lib/product-usage";
import styles from "@/components/Interior.module.css";

export const metadata: Metadata = pageMetadata('/science', {
  title: "What’s Inside | Ingredients & Supplement Facts | MOTION",
  description:
    "Explore the MOTION formula: eight active ingredients, 40mg natural caffeine per pouch, and zero nicotine, tobacco, or microplastics. See the product label.",
});

export default function SciencePage() {
  return (
    <div className={styles.page}>
      <section className={`${styles.scienceHero} ${styles.container}`}>
        <div className={styles.scienceCopy}>
          <h1>
            Small pouch.
            <br />
            <span>Big intent.</span>
          </h1>
          <p className={styles.lead}>
            Eight active ingredients. Three flavors. One formula.
            <br />
            Get to know what goes into every pouch.
          </p>
          <a className={styles.button} href="#formula">
            Explore the formula
          </a>
        </div>
        <figure className={styles.scienceBlueprint}>
          <div className={styles.productGlow} aria-hidden="true" />
          <a
            className={styles.blueprintLink}
            href="/campaign/motion-can-blueprint.webp"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="View the full-size MOTION can blueprint in a new tab"
          >
            <Image
              className={styles.blueprintImage}
              src="/campaign/motion-can-blueprint.webp"
              alt="MOTION can blueprint showing the lid, rim, body, and labels in an exploded view, with top and side profiles below."
              width={1122}
              height={1402}
              sizes="(max-width: 760px) 90vw, (max-width: 1300px) 45vw, 570px"
              loading="eager"
            />
            <span className={styles.blueprintCaption}>
              View full-size blueprint
            </span>
          </a>
        </figure>
      </section>
      <dl className={`${styles.factStrip} ${styles.container}`}>
        <div>
          <dt>Natural caffeine / pouch</dt>
          <dd>
            {CAFFEINE_PER_POUCH_MG}<span>mg</span>
          </dd>
        </div>
        <div>
          <dt>Pouches / can</dt>
          <dd>20</dd>
        </div>
        <div>
          <dt>Active ingredients / formula</dt>
          <dd>{ACTIVE_INGREDIENT_COUNT}</dd>
        </div>
        <div>
          <dt>Nicotine + tobacco</dt>
          <dd>Zero</dd>
        </div>
      </dl>

      <section
        className={`${styles.formulaSection} ${styles.container}`}
        id="formula"
        aria-labelledby="formula-title"
      >
        <div className={styles.formulaIntro}>
          <h2 id="formula-title">
            Know your
            <br />
            <span>MOTION.</span>
          </h2>
          <p>
            Eight active ingredients, including two sources of natural caffeine.
            Listed amounts are per pouch, from the product’s Supplement Facts label.
          </p>
          <a className={styles.textLink} href="#label">
            Read the label
          </a>
          <div className={styles.servingNote}>
            <span>Serving size</span>
            <strong>One pouch</strong>
            <span>Servings per container</span>
            <strong>20 pouches</strong>
          </div>
        </div>
        <div className={styles.ingredientList}>
          {productFacts.map((ingredient) => (
            <details className={styles.ingredient} key={ingredient.name}>
              <summary>
                <span>{ingredient.name}</span>
                <strong className={ingredient.purpose ? styles.ingredientPurpose : undefined}>
                  {ingredient.purpose ?? <>{ingredient.amount}<small>{ingredient.unit}</small></>}
                </strong>
                <span className={styles.plus} aria-hidden="true" />
              </summary>
              <p>{ingredient.detail}</p>
            </details>
          ))}
          <p className={styles.note}>{CAFFEINE_SOURCE_NOTE}</p>
          <p className={styles.note}>
            Daily Values are not established for the listed actives except
            Vitamin B12. See the full label for all ingredients and directions.
          </p>
        </div>
      </section>

      <section
        className={`${styles.materials} ${styles.container}`}
        aria-labelledby="materials-heading"
      >
        <div className={styles.zeroMark} aria-hidden="true">
          0<span>{"///"}</span>
        </div>
        <div>
          <h2 id="materials-heading">
            Zero
            <br />
            microplastics.
            <br />
            <span>Even the pouch.</span>
          </h2>
          <p>
            MOTION is made without microplastics, including the formula and the
            pouch material itself.
          </p>
          <div className={styles.materialTags}>
            <span>Zero nicotine</span>
            <span>Zero tobacco</span>
            <span>Zero microplastics</span>
          </div>
        </div>
      </section>

      <section
        className={`${styles.labelSection} ${styles.container}`}
        id="label"
        aria-labelledby="label-title"
      >
        <div>
          <h2 id="label-title">
            The full
            <br />
            <span>picture.</span>
          </h2>
          <p>
            Read the Supplement Facts, other ingredients, and directions on the
            product label.
          </p>
          <button
            className={styles.outlineButton}
            type="button"
            popoverTarget="motion-full-label"
          >
            View full-size label
          </button>
          <details className={styles.labelDetails}>
            <summary>
              Other ingredients{" "}
              <span className={styles.plus} aria-hidden="true" />
            </summary>
            <p>
              Calcium phosphate, silicon dioxide, maltodextrin, dextrin, stevia,
              natural flavor, menthol, and salt.
            </p>
          </details>
          <div className={styles.usage}>
            <h3>Keep it simple.</h3>
            <p>
              {PRODUCT_USAGE}
            </p>
          </div>
        </div>
        <div className={styles.labelImage}>
          <ProductSpin
            label="Performance Pouches"
            theme="blue"
            image="/can-v3.png"
            view="label"
          />
          <button
            type="button"
            className={styles.labelZoom}
            popoverTarget="motion-full-label"
            aria-label="Enlarge the MOTION product label"
          >
            <span aria-hidden="true">+</span>
          </button>
        </div>
      </section>
      <div
        id="motion-full-label"
        popover="auto"
        className={styles.labelPopover}
        role="dialog"
        aria-label="MOTION product label"
      >
        <div className={styles.labelPopoverHeader}>
          <span>MOTION / Product label</span>
          <button
            type="button"
            popoverTarget="motion-full-label"
            popoverTargetAction="hide"
            aria-label="Close full-size label"
          >
            Close <span aria-hidden="true">×</span>
          </button>
        </div>
        <a className={styles.labelFullArtwork} href={CAN_BACK_ARTWORK} target="_blank" rel="noopener noreferrer"
          aria-label="Open the full-resolution MOTION product label in a new tab">
          <Image src={CAN_BACK_ARTWORK} alt="MOTION pouch label with Supplement Facts, other ingredients, directions and warnings"
            width={1254} height={1254} sizes="(max-width: 760px) 90vw, 78vh" unoptimized />
          <span>Open full-resolution label <span aria-hidden="true">↗</span></span>
        </a>
      </div>
      <section className={`${styles.endCta} ${styles.container}`}>
        <div>
          <h2>Find your flavor.</h2>
        </div>
        <div className={styles.actions}>
          <Link className={styles.button} href="/#flavors">
            Explore the flavors
          </Link>
          <CustomerHelpButton
            mode="support"
            className={styles.secondaryButton}
          />
        </div>
      </section>
      <p className={`${styles.finePrint} ${styles.container}`}>
        Contains caffeine. Not for use by children. The product label advises
        consulting a healthcare professional before use if pregnant, nursing,
        taking medication, or if you have a medical condition. These statements
        have not been evaluated by the Food and Drug Administration. This
        product is not intended to diagnose, treat, cure, or prevent any
        disease.
      </p>
    </div>
  );
}

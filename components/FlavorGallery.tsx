"use client";

import { memo, useState } from "react";
import Image from "next/image";
import ProductSpin from "./ProductSpin";
import { shopFlavor } from "@/lib/shop-flavors";
import styles from "./Shop.module.css";

export default memo(function FlavorGallery({ flavor }: { flavor: string }) {
  const selected = shopFlavor(flavor);
  const [view, setView] = useState<"can" | "label">("can");
  return (
    <div className={styles.gallery}>
      <div className={styles.stage}>
        <Image className={styles.urusBackdrop} src="/campaign/urus-cutout.webp" alt="" aria-hidden="true"
          width={1600} height={900} sizes="(max-width: 900px) 150vw, 85vw" />
        <div className={styles.productView}>
          {view === "can" ? <Image
            className={styles.canImage}
            src={`/campaign/shop-cans/${selected.theme}-transparent-2026-11-06.png`}
            alt={`MOTION ${flavor} nicotine-free pouch can`}
            width={1363}
            height={1154}
            quality={90}
            sizes="(max-width: 900px) 90vw, 44vw"
            loading="eager"
            fetchPriority="high"
            draggable={false}
          /> : <ProductSpin
            key={`${flavor}-${view}`}
            label={flavor}
            theme={selected.theme}
            image={selected.image}
            view={view}
            rotatable={false}
            frontFacing
          />}
        </div>
      </div>
      <div className={styles.galleryFooter}>
        <div className={styles.viewSwitch} aria-label="Product views">
          <button
            type="button"
            aria-pressed={view === "can"}
            onClick={() => setView("can")}
          >
            The can
          </button>
          <button
            type="button"
            aria-pressed={view === "label"}
            onClick={() => setView("label")}
          >
            The label
          </button>
        </div>
        <a href="/science">Inside every pouch</a>
      </div>
    </div>
  );
});

import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { privatePath } from '@/lib/privacy';
import ProductSpin from "./ProductSpin";
import styles from "./PageKit.module.css";

export function PageHero({ eyebrow, title, description, children, image, imageAlt = "", wide = false, product }: {
  eyebrow?: string; title: ReactNode; description: string; children?: ReactNode;
  image?: string; imageAlt?: string; wide?: boolean;
  product?: { label: string; theme: string; image: string };
}) {
  return <section className={`${styles.hero} ${(!image && !product) || wide ? styles.heroWide : ""}`}>
    <div className={styles.heroCopy}>
      {eyebrow && <p className={styles.eyebrow}>{eyebrow}</p>}
      <h1>{title}</h1>
      <p className={styles.lead}>{description}</p>
      {children && <div className={styles.actions}>{children}</div>}
    </div>
    {product ? <div className={`${styles.heroMedia} ${styles.heroProduct}`}><ProductSpin {...product} /></div> : image && <div className={styles.heroMedia}>
      <Image src={image} alt={imageAlt} fill priority sizes="(max-width: 800px) 90vw, 46vw" />
    </div>}
  </section>;
}

export function PageButton({ href, children, secondary = false }: { href: string; children: ReactNode; secondary?: boolean }) {
  const className = secondary ? styles.secondaryButton : styles.button;
  return privatePath(href) ? <a className={className} href={href}>{children}</a> : <Link className={className} href={href}>{children}</Link>;
}

export function DetailRows({ items }: { items: { title: string; body: string }[] }) {
  return <div className={styles.detailRows}>{items.map(item => <div key={item.title}>
    <h3>{item.title}</h3><p>{item.body}</p>
  </div>)}</div>;
}

export function PageQuestions({ items }: { items: { question: string; answer: string }[] }) {
  return <div className={styles.questions}>{items.map(item => <details key={item.question}>
    <summary>{item.question}<span aria-hidden="true">+</span></summary><p>{item.answer}</p>
  </details>)}</div>;
}

export function NextMove({ title = "Find your motion.", description = "Blue Raspberry. Mint. Mango. Your next favorite is right here.", href = "/shop", label = "Build your box" }: {
  title?: string; description?: string; href?: string; label?: string;
}) {
  return <section className={styles.nextMove}>
    <div><h2>{title}</h2><p>{description}</p></div>
    <PageButton href={href}>{label}</PageButton>
  </section>;
}

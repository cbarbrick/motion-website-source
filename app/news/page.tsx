import { pageMetadata } from '@/lib/site';
import type { Metadata } from "next";
import Link from "next/link";
import { ARTICLES } from "@/lib/news";
import { NextMove, PageButton, PageHero } from "@/components/PageKit";
import s from "@/components/PageKit.module.css";
export const metadata: Metadata = pageMetadata('/news', { title: "The MOTION Journal | News & Guides", description: "Explore the MOTION journal: product guides, ingredients and the story behind the brand.", alternates: { canonical: "/news" } });
export default function NewsIndex() {
  return <div className={s.page}>
    <PageHero title={<>A little<br /><span>perspective.</span></>} description="The product, the people, and the details behind MOTION. Read up, then make your move."><PageButton href="/science" secondary>Explore the formula</PageButton></PageHero>
    <section className={s.section} aria-label="MOTION articles"><div className={s.journal}>{ARTICLES.map(a => <Link key={a.slug} href={`/news/${a.slug}`}><span>{a.category}</span><div><h2>{a.title}</h2><p>{a.excerpt}</p><small>READ THE STORY</small></div></Link>)}</div></section>
    <NextMove />
  </div>;
}

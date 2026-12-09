import { pageMetadata } from '@/lib/site';
import type { Metadata } from 'next'
import { SITE_URL } from '@/lib/site'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ARTICLES, getArticle } from '@/lib/news'
import { ARTICLE_BODIES } from '../content'

const SITE = SITE_URL

export function generateStaticParams() {
  return ARTICLES.map((a) => ({ slug: a.slug }))
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const a = getArticle(slug)
  if (!a) return {}
  const url = `/news/${a.slug}`
  return pageMetadata(url, {
    title: a.metaTitle,
    description: a.metaDescription,
    keywords: a.keywords,
    alternates: { canonical: url },
    openGraph: {
      type: 'article',
      title: a.metaTitle,
      description: a.metaDescription,
      url,
      images: ['/can-v3.png'],
      publishedTime: a.datePublished,
      modifiedTime: a.dateModified,
      authors: [a.author],
    },
  })
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })
}

export default async function ArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const article = getArticle(slug)
  const body = ARTICLE_BODIES[slug]
  if (!article || !body) notFound()

  const url = `${SITE}/news/${article.slug}`

  // Article schema — author Person, publisher Organization, dates. Boosts rich results + entity signals.
  const articleLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.title,
    description: article.metaDescription,
    image: `${SITE}/can-v3.png`,
    datePublished: article.datePublished,
    dateModified: article.dateModified,
    author: { '@type': 'Person', name: article.author },
    publisher: {
      '@type': 'Organization',
      name: 'MOTION',
      logo: { '@type': 'ImageObject', url: `${SITE}/motion-logo-official.png` },
    },
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
  }

  // FAQPage schema — highest-impact for AI Overview / People-Also-Ask citations.
  const faqLd = article.faqs.length
    ? {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: article.faqs.map((f) => ({
          '@type': 'Question',
          name: f.q,
          acceptedAnswer: { '@type': 'Answer', text: f.a },
        })),
      }
    : null

  const related = article.related
    .map((s) => getArticle(s))
    .filter((a): a is NonNullable<typeof a> => Boolean(a))

  return (
    <article className="sec article">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(articleLd) }} />
      {faqLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />
      )}

      <div className="wrap article-wrap">
        <nav className="article-crumbs" aria-label="Breadcrumb">
          <Link href="/news">News</Link> <span>/</span> <span>{article.category}</span>
        </nav>

        <header className="article-head">
          <span className="article-tag">{article.category}</span>
          <h1>{article.title}</h1>
          <div className="article-byline">
            By {article.author} &middot; Updated {formatDate(article.dateModified)}
          </div>
        </header>

        <div className="article-body">{body}</div>

        {article.faqs.length > 0 && (
          <section className="article-faq">
            <h2>Frequently asked questions</h2>
            {article.faqs.map((f) => (
              <div className="article-faq-item" key={f.q}>
                <h3>{f.q}</h3>
                <p>{f.a}</p>
              </div>
            ))}
          </section>
        )}

        <div className="article-cta">
          <h2>The clean way to stay sharp</h2>
          <p>Clean energy, real focus, zero nicotine: every ingredient and dose out in the open.</p>
          <div className="article-cta-row">
            <Link className="btn btn-primary" href="/shop">Explore MOTION pouches</Link>
            <Link className="btn btn-ghost" href="/science">See the ingredient science</Link>
          </div>
        </div>

        {related.length > 0 && (
          <section className="article-related">
            <h2>Keep reading</h2>
            <div className="article-related-grid">
              {related.map((r) => (
                <Link key={r.slug} href={`/news/${r.slug}`} className="article-related-card">
                  <span className="news-card-tag">{r.category}</span>
                  <h3>{r.title}</h3>
                  <span className="news-card-cta">Read</span>
                </Link>
              ))}
            </div>
          </section>
        )}

        <p className="article-disclaimer">
          These statements have not been evaluated by the Food and Drug Administration. This product is not
          intended to diagnose, treat, cure, or prevent any disease. Contains caffeine.
        </p>
      </div>
    </article>
  )
}

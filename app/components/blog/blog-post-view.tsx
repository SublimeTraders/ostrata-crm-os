import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/config";
import { LocaleAlternatesData } from "@/components/site/locale-alternates-data";

export type BlogPostViewData = {
  slug: string;
  title: string;
  excerpt: string;
  bodyHtml: string;
  publishedAt: string | null;
  coverUrl: string | null;
  coverAlt: string | null;
  category: string | null;
  tags: string[];
};

export type BlogRelatedPost = {
  slug: string;
  title: string;
  publishedAt: string | null;
};

type BlogPostViewCopy = {
  backToBlog: string;
  relatedTitle: string;
};

type BlogPostViewProps = {
  locale: AppLocale;
  post: BlogPostViewData;
  related: BlogRelatedPost[];
  copy: BlogPostViewCopy;
  /** Localized paths for the language switcher, e.g. `{ en: "/blog/…", fr: "/fr/blog/…" }`. */
  localeAlternates?: Partial<Record<AppLocale, string>>;
};

function formatPublishedDate(value: string | null, locale: AppLocale): string | null {
  if (!value) return null;
  try {
    return new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-GB", {
      year: "numeric",
      month: "long",
      day: "numeric",
    }).format(new Date(value));
  } catch {
    return null;
  }
}

export function BlogPostView({
  locale,
  post,
  related,
  copy,
  localeAlternates,
}: BlogPostViewProps) {
  const dateLabel = formatPublishedDate(post.publishedAt, locale);

  return (
    <article className="blog-page blog-page--article">
      {localeAlternates ? <LocaleAlternatesData paths={localeAlternates} /> : null}
      <div className="blog-page-wrap blog-page-wrap--article">
        <Link href="/blog" className="blog-post-back">
          ← {copy.backToBlog}
        </Link>

        <header className="blog-post-header">
          {dateLabel || post.category ? (
            <p className="blog-post-meta">
              {post.category ? <span>{post.category}</span> : null}
              {post.category && dateLabel ? <span aria-hidden> · </span> : null}
              {dateLabel ? <time dateTime={post.publishedAt ?? undefined}>{dateLabel}</time> : null}
            </p>
          ) : null}

          <h1 className="blog-post-title">{post.title}</h1>

          {post.excerpt ? <p className="blog-post-excerpt">{post.excerpt}</p> : null}

          {post.coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={post.coverUrl}
              alt={post.coverAlt ?? post.title}
              className="blog-post-cover"
              loading="eager"
            />
          ) : null}
        </header>

        <div
          className="blog-post-body"
          dangerouslySetInnerHTML={{ __html: post.bodyHtml }}
        />

        {related.length > 0 ? (
          <section className="blog-related" aria-labelledby="blog-related-title">
            <h2 id="blog-related-title" className="blog-related-title">
              {copy.relatedTitle}
            </h2>
            <ul className="blog-related-list">
              {related.map((item) => (
                <li key={item.slug} className="blog-related-item">
                  <Link href={{ pathname: "/blog/[slug]", params: { slug: item.slug } }}>
                    {item.title}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </article>
  );
}

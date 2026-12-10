import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/config";

export type BlogIndexPost = {
  slug: string;
  title: string;
  excerpt: string;
  publishedAt: string | null;
  coverUrl: string | null;
  coverAlt: string | null;
  category: string | null;
  tags: string[];
};

type BlogIndexCopy = {
  title: string;
  subtitle: string;
  empty: string;
  previousPage: string;
  nextPage: string;
  pageLabel: string;
};

type BlogIndexProps = {
  locale: AppLocale;
  posts: BlogIndexPost[];
  copy: BlogIndexCopy;
  page: number;
  totalPages: number;
  total: number;
};

function formatPublishedDate(value: string | null, locale: AppLocale): string | null {
  if (!value) return null;
  try {
    return new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-GB", {
      year: "numeric",
      month: "short",
      day: "numeric",
    }).format(new Date(value));
  } catch {
    return null;
  }
}

function pageHref(page: number): "/blog" | { pathname: "/blog"; query: { page: string } } {
  if (page <= 1) return "/blog";
  return { pathname: "/blog", query: { page: String(page) } };
}

export function BlogIndex({ locale, posts, copy, page, totalPages, total }: BlogIndexProps) {
  const showPagination = total > 0 && totalPages > 1;

  return (
    <div className="blog-page">
      <div className="blog-page-wrap blog-page-wrap--index">
        <header className="blog-page-header">
          <h1 className="blog-page-title">{copy.title}</h1>
          <p className="blog-page-subtitle">{copy.subtitle}</p>
        </header>

        {posts.length === 0 ? (
          <p className="blog-index-empty">{copy.empty}</p>
        ) : (
          <ul className="blog-index-grid">
            {posts.map((post) => {
              const dateLabel = formatPublishedDate(post.publishedAt, locale);

              return (
                <li key={post.slug} className="blog-index-card">
                  <Link
                    href={{ pathname: "/blog/[slug]", params: { slug: post.slug } }}
                    className="blog-index-card-link"
                  >
                    <div className="blog-index-thumb">
                      {post.coverUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={post.coverUrl}
                          alt={post.coverAlt ?? post.title}
                          className="blog-index-thumb-img"
                          loading="lazy"
                        />
                      ) : (
                        <span className="blog-index-thumb-placeholder" aria-hidden />
                      )}
                    </div>

                    <div className="blog-index-card-body">
                      <div className="blog-index-meta">
                        {post.category ? (
                          <span className="blog-index-category">{post.category}</span>
                        ) : null}
                        {post.category && dateLabel ? (
                          <span className="blog-index-meta-sep" aria-hidden>
                            ·
                          </span>
                        ) : null}
                        {dateLabel ? (
                          <time dateTime={post.publishedAt ?? undefined}>{dateLabel}</time>
                        ) : null}
                      </div>

                      <h2 className="blog-index-card-title">{post.title}</h2>

                      {post.excerpt ? (
                        <p className="blog-index-card-excerpt">{post.excerpt}</p>
                      ) : null}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}

        {showPagination ? (
          <nav className="blog-index-pagination" aria-label={copy.pageLabel}>
            {page > 1 ? (
              <Link href={pageHref(page - 1)} className="blog-index-page-link">
                ← {copy.previousPage}
              </Link>
            ) : (
              <span className="blog-index-page-link is-disabled">← {copy.previousPage}</span>
            )}

            <span className="blog-index-page-status">
              {copy.pageLabel
                .replace("{page}", String(page))
                .replace("{total}", String(totalPages))}
            </span>

            {page < totalPages ? (
              <Link href={pageHref(page + 1)} className="blog-index-page-link">
                {copy.nextPage} →
              </Link>
            ) : (
              <span className="blog-index-page-link is-disabled">{copy.nextPage} →</span>
            )}
          </nav>
        ) : null}
      </div>
    </div>
  );
}

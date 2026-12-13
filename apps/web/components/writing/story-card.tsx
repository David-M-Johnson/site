import Link from "next/link";
import type { WritingDoc } from "../../lib/content";

function formatPublishedDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric"
  }).format(parsed);
}

type StoryCardProps = {
  post: WritingDoc;
  featured?: boolean;
  variant?: "lead" | "column" | "brief";
};

export function StoryCard({ post, featured = false, variant = "column" }: StoryCardProps) {
  const titleClass =
    variant === "lead"
      ? "text-3xl md:text-5xl"
      : variant === "brief"
        ? "text-xl md:text-2xl"
        : featured
          ? "text-3xl md:text-4xl"
          : "text-2xl md:text-3xl";

  const wrapperClass =
    variant === "lead"
      ? "news-story news-story-lead border-x border-y border-border/65 px-4 py-5 md:px-6"
      : variant === "brief"
        ? "news-story news-story-brief border-y border-border/55 py-4"
        : "news-story news-story-column border-y border-border/55 py-5";

  const deckClass = variant === "brief" ? "news-story-deck mt-2 text-base" : "news-story-deck mt-3";
  const bylineClass = variant === "lead" ? "news-byline text-[0.7rem]" : "news-byline";
  const ctaLabel = variant === "lead" ? "Read front-page story" : "Continue on page";
  const dateLabel = formatPublishedDate(post.publishedAt);

  return (
    <article className={wrapperClass}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <p className="news-kicker">{post.sectionLabel}</p>
        {dateLabel ? <p className="text-xs uppercase tracking-[0.1em] text-muted">{dateLabel}</p> : null}
      </div>

      <h2 className={`mt-2 font-semibold leading-tight text-text ${titleClass}`}>
        <Link href={`/writing/${post.writingSlug}`} className="transition-colors hover:text-accent-ink">
          {post.title}
        </Link>
      </h2>

      <p className={deckClass}>{post.excerpt}</p>

      <div className="mt-4 flex items-center justify-between gap-3 border-t border-border/40 pt-3">
        <p className={bylineClass}>By David McQueston Johnson</p>
        <Link
          href={`/writing/${post.writingSlug}`}
          className="text-sm font-semibold uppercase tracking-[0.08em] text-accent-ink transition hover:text-text"
        >
          {ctaLabel}
        </Link>
      </div>
    </article>
  );
}

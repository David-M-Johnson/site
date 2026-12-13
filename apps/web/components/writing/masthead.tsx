type MastheadProps = {
  title: string;
  kicker?: string;
  subtitle?: string;
  rightDetail?: string;
  compact?: boolean;
  variant?: "default" | "frontpage";
  strapline?: string;
};

export function Masthead({
  title,
  kicker = "THE WRITING DESK",
  subtitle,
  rightDetail,
  compact = false,
  variant = "default",
  strapline
}: MastheadProps) {
  const titleClass = compact ? "text-4xl md:text-5xl" : "text-5xl md:text-7xl";
  const titleWords = title.trim().split(/\s+/);
  const frontLeftTitle = titleWords.length > 1 ? titleWords[0] : "";
  const frontRightTitle = titleWords.length > 1 ? titleWords.slice(1).join(" ") : title;

  if (variant === "frontpage") {
    return (
      <header className="news-masthead news-front-masthead border-y border-border/65 py-4 md:py-6">
        <div className="flex items-end justify-between gap-4">
          <p className="news-kicker">{kicker}</p>
          {rightDetail ? <p className="news-kicker text-right">{rightDetail}</p> : null}
        </div>

        <div className="news-front-title-row mt-3">
          {titleWords.length > 1 ? (
            <>
              <span className="news-front-title-part news-front-title-left">{frontLeftTitle}</span>
              <span className="news-front-title-ornament" aria-hidden="true">
                ❦
              </span>
              <span className="news-front-title-part news-front-title-right">{frontRightTitle}</span>
            </>
          ) : (
            <span className="news-front-title-part col-span-3 text-center">{title}</span>
          )}
        </div>

        <p className="news-front-strapline mt-3">{strapline ?? "World Dispatches • Reflections • Personal Columns"}</p>
        {subtitle ? <p className="news-deck news-front-subtitle mt-4 max-w-4xl">{subtitle}</p> : null}
      </header>
    );
  }

  return (
    <header className="news-masthead border-y border-border/65 py-4 md:py-5">
      <div className="flex items-end justify-between gap-4">
        <p className="news-kicker">{kicker}</p>
        {rightDetail ? <p className="news-kicker text-right">{rightDetail}</p> : null}
      </div>
      <h1 className={`news-masthead-title mt-2 text-center font-semibold text-text ${titleClass}`}>{title}</h1>
      {subtitle ? <p className="news-deck mt-3 max-w-3xl">{subtitle}</p> : null}
    </header>
  );
}

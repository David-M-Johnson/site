import Link from "next/link";
import type { WritingShowcaseItem } from "../../content/writing-index";
import { WritingTabStrip } from "./writing-tab-strip";

const HOME_FEATURE_KEY = "cornells-secular-sabbath";
const HOME_LEFT_KEYS = ["hey-zeus", "the-weight-of-story"] as const;
const HOME_RAIL_KEYS = [
  "windows-imply-doors",
  "life-death-and-dirty-dishes",
  "stuck-in-the-middle-with-me",
  "brownian-motion-and-thermal-diffusion",
  "gamma-ray-spectroscopy",
  "against-trademark-dilution-as-a-cause-of-action"
] as const;
const SECTION_CURATION = {
  essays: {
    feature: "cornells-secular-sabbath",
    left: ["windows-imply-doors", "life-death-and-dirty-dishes"]
  },
  science: {
    feature: "brownian-motion-and-thermal-diffusion",
    left: ["gamma-ray-spectroscopy", "muon-decay-lifetime-measurements"]
  },
  narrative: {
    feature: "hey-zeus",
    left: ["stuck-in-the-middle-with-me"]
  }
} as const;

export type WritingSectionKey = "essays" | "science" | "narrative";
type WritingSectionTab = WritingSectionKey;

export type ResolvedWritingItem = WritingShowcaseItem & {
  sectionKey: WritingSectionKey;
  href?: string;
  isExternal?: boolean;
  imageSrc: string | null;
  excerpt: string;
  publishedAt: string | null;
};

type WritingFrontPageProps = {
  essaysItems: ResolvedWritingItem[];
  scienceItems: ResolvedWritingItem[];
  narrativeItems: ResolvedWritingItem[];
  substackUrl?: string;
};

function itemId(item: ResolvedWritingItem): string {
  return item.imageKey;
}

function itemSeriesId(item: ResolvedWritingItem): string {
  return item.seriesKey ?? `item:${itemId(item)}`;
}

function lookupItems(items: ResolvedWritingItem[], keys: readonly string[]): ResolvedWritingItem[] {
  const byId = new Map(items.map((item) => [itemId(item), item]));
  return keys.map((key) => byId.get(key)).filter((item): item is ResolvedWritingItem => Boolean(item));
}

function distributeRelatedItems(items: ResolvedWritingItem[]): ResolvedWritingItem[] {
  const buckets = new Map<string, ResolvedWritingItem[]>();
  const order: string[] = [];

  for (const item of items) {
    const key = itemSeriesId(item);
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.push(item);
    } else {
      buckets.set(key, [item]);
      order.push(key);
    }
  }

  const distributed: ResolvedWritingItem[] = [];

  while (distributed.length < items.length) {
    let progressed = false;

    for (const key of order) {
      const bucket = buckets.get(key);
      if (!bucket?.length) {
        continue;
      }

      distributed.push(bucket.shift()!);
      progressed = true;
    }

    if (!progressed) {
      break;
    }
  }

  return distributed;
}

function remainingItems(
  items: ResolvedWritingItem[],
  excluded: Set<string>,
  preferredKeys: readonly string[] = []
): ResolvedWritingItem[] {
  const preferred = lookupItems(items, preferredKeys).filter((item) => !excluded.has(itemId(item)));
  const fallback = distributeRelatedItems(
    items.filter((item) => !excluded.has(itemId(item)) && !preferredKeys.includes(itemId(item)))
  );
  return [...preferred, ...fallback];
}

function formatPublishedDate(value: string | null | undefined, style: "compact" | "long"): string | null {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;

  const appearsYearOnly =
    parsed.getUTCMonth() === 0 &&
    parsed.getUTCDate() === 1 &&
    parsed.getUTCHours() === 0 &&
    parsed.getUTCMinutes() === 0 &&
    parsed.getUTCSeconds() === 0;

  if (appearsYearOnly) {
    return String(parsed.getUTCFullYear());
  }

  return new Intl.DateTimeFormat("en-US", {
    month: style === "compact" ? "short" : "long",
    day: "numeric",
    year: "numeric"
  }).format(parsed);
}

function itemMeta(item: ResolvedWritingItem, style: "compact" | "long"): string {
  const published = formatPublishedDate(item.publishedAt, style);
  if (published) {
    return published.toUpperCase();
  }
  if (item.availabilityLabel) {
    return item.availabilityLabel.toUpperCase();
  }
  if (item.eyebrow) {
    return item.eyebrow.toUpperCase();
  }
  return item.sectionKey.toUpperCase();
}

function isPdfHref(href: string | undefined): boolean {
  return Boolean(href?.toLowerCase().endsWith(".pdf"));
}

function itemDetailChips(item: ResolvedWritingItem): string[] {
  const chips = new Set<string>();

  if (item.eyebrow) {
    chips.add(item.eyebrow);
  }

  if (item.availabilityLabel) {
    chips.add(item.availabilityLabel);
  } else if (isPdfHref(item.href)) {
    chips.add("PDF");
  } else if (item.isExternal) {
    chips.add("External");
  } else if (item.href) {
    chips.add("Read online");
  }

  return Array.from(chips);
}

function StoryLink({ item, className }: { item: ResolvedWritingItem; className: string }) {
  if (!item.href) {
    return <span className={className}>{item.title}</span>;
  }

  if (isPdfHref(item.href)) {
    return (
      <a href={item.href} className={`${className} transition-colors hover:text-accent-ink`}>
        {item.title}
      </a>
    );
  }

  if (item.isExternal) {
    return (
      <a
        href={item.href}
        target="_blank"
        rel="noreferrer"
        className={`${className} transition-colors hover:text-accent-ink`}
      >
        {item.title}
      </a>
    );
  }

  return (
    <Link href={item.href} className={`${className} transition-colors hover:text-accent-ink`}>
      {item.title}
    </Link>
  );
}

function ArticleImage({
  item,
  className = ""
}: {
  item: ResolvedWritingItem;
  className?: string;
}) {
  if (!item.imageSrc) {
    return null;
  }

  return (
    <div className={`overflow-hidden rounded-[4px] bg-surface-2/16 ${className}`}>
      <img
        src={item.imageSrc}
        alt={item.imageAlt ?? item.title}
        className="block w-full h-auto object-contain"
      />
    </div>
  );
}

function FrontCard({ item }: { item: ResolvedWritingItem }) {
  return (
    <article className="pb-9 last:pb-0">
      <ArticleImage item={item} />
      <div className="pt-4">
        <h2 className="font-semibold leading-[1.08] text-[clamp(1.26rem,2.1vw,1.65rem)] text-text">
          <StoryLink item={item} className="" />
        </h2>
        {item.excerpt ? (
          <p className="mt-3 max-w-[28rem] text-[1.02rem] leading-8 text-muted">{item.excerpt}</p>
        ) : null}
        <p className="mt-3 text-[0.72rem] uppercase tracking-[0.16em] text-muted/68">{itemMeta(item, "compact")}</p>
      </div>
    </article>
  );
}

function FeatureArticle({ item }: { item: ResolvedWritingItem }) {
  return (
    <article className="mx-auto max-w-[48rem]">
      <ArticleImage item={item} className="shadow-[0_0_0_1px_rgba(0,0,0,0.02)]" />
      <div className="px-1 pt-7 text-center md:px-4 md:pt-9">
        <h2 className="font-semibold leading-[0.98] text-[clamp(1.52rem,2.8vw,2.4rem)] text-text">
          <StoryLink item={item} className="" />
        </h2>
        {item.excerpt ? (
          <p className="mx-auto mt-4 max-w-[36rem] text-[1.18rem] leading-8 text-muted">{item.excerpt}</p>
        ) : null}
        <p className="mt-4 text-[0.82rem] uppercase tracking-[0.18em] text-muted/88">{itemMeta(item, "compact")}</p>
      </div>
    </article>
  );
}

function TopicListItem({
  item,
  featured = false
}: {
  item: ResolvedWritingItem;
  featured?: boolean;
}) {
  const hasImage = Boolean(item.imageSrc);
  const detailChips = itemDetailChips(item);

  return (
    <article
      className={`grid gap-6 py-8 md:gap-10 md:py-10 ${
        hasImage ? "md:grid-cols-[minmax(0,1fr)_20rem]" : "md:grid-cols-1"
      }`}
    >
      <div className="min-w-0 md:flex md:min-h-[12rem] md:flex-col md:justify-between">
        <h2
          className={`font-semibold leading-[1.04] text-text ${
            featured
              ? "text-[clamp(2.7rem,4.6vw,3.9rem)] tracking-[-0.04em]"
              : "text-[clamp(2rem,3.2vw,3rem)] tracking-[-0.035em]"
          }`}
        >
          <StoryLink item={item} className="" />
        </h2>
        {item.excerpt ? (
          <p
            className={`mt-3 max-w-[44rem] text-muted ${
              featured ? "text-[1.2rem] leading-[1.5]" : "text-[1.12rem] leading-[1.48]"
            }`}
          >
            {item.excerpt}
          </p>
        ) : null}

        <div className="mt-5">
          <p className="text-[0.84rem] uppercase tracking-[0.18em] text-muted/84">
            {itemMeta(item, featured ? "long" : "compact")}
          </p>
          {featured && detailChips.length > 0 ? (
            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3 text-[0.82rem] uppercase tracking-[0.16em] text-muted/78">
              {detailChips.map((chip) => (
                <span key={chip} className="inline-flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="writing-divider-dot h-[0.55rem] w-[0.55rem] rounded-full border bg-surface-2/45"
                  />
                  {chip}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      {hasImage ? (
        <div className="md:justify-self-end">
          <ArticleImage item={item} className="w-full md:w-[20rem]" />
        </div>
      ) : null}
    </article>
  );
}

function RailItem({ item }: { item: ResolvedWritingItem }) {
  return (
    <article className="grid grid-cols-[minmax(0,1fr)_4.75rem] items-start gap-4 py-5 first:pt-0 last:pb-0">
      <div>
        <h3 className="font-semibold leading-[1.14] text-[1.07rem] text-text">
          <StoryLink item={item} className="" />
        </h3>
        <p className="mt-3 text-[0.72rem] uppercase tracking-[0.16em] text-muted/68">{itemMeta(item, "compact")}</p>
      </div>
      {item.imageSrc ? (
        <div className="overflow-hidden rounded-[4px] bg-surface-2/16">
          <img
            src={item.imageSrc}
            alt={item.imageAlt ?? item.title}
            className="block w-[4.75rem] h-auto object-contain"
          />
        </div>
      ) : (
        <div />
      )}
    </article>
  );
}

function TopicListView({
  title,
  items
}: {
  title: string;
  items: ResolvedWritingItem[];
}) {
  return (
    <section className="mx-auto max-w-[70rem] pt-5 md:pt-7">
      <h2 className="sr-only">{title}</h2>
      <div className="writing-divider-y divide-y">
        {items.map((item, index) => (
          <TopicListItem key={itemId(item)} item={item} featured={index === 0} />
        ))}
      </div>
    </section>
  );
}

function FrontLayout({
  feature,
  leftItems,
  railItems,
  railTitle
}: {
  feature: ResolvedWritingItem;
  leftItems: ResolvedWritingItem[];
  railItems: ResolvedWritingItem[];
  railTitle: string;
}) {
  return (
    <div className="mt-4 grid gap-10 lg:grid-cols-[minmax(0,0.88fr)_minmax(0,1.8fr)_minmax(15rem,0.88fr)] lg:gap-0">
      <aside className="order-2 lg:order-1 lg:pr-7">
        <div>
          {leftItems.map((item) => (
            <div key={itemId(item)} className="py-9 first:pt-0 last:pb-0">
              <FrontCard item={item} />
            </div>
          ))}
        </div>
      </aside>

      <section className="writing-divider-rule order-1 lg:border-x lg:px-8">
        <FeatureArticle item={feature} />
      </section>

      <aside className="order-3 lg:pl-5">
        <header className="pb-4">
          <p className="field-note-label">{railTitle}</p>
        </header>
        <div className="pt-5">
          {railItems.map((item) => (
            <RailItem key={itemId(item)} item={item} />
          ))}
        </div>
      </aside>
    </div>
  );
}

function sectionTitle(tab: WritingSectionTab): string {
  if (tab === "essays") return "Essays";
  if (tab === "science") return "Science";
  return "Narrative";
}

function buildOrderedSectionItems(tab: WritingSectionTab, items: ResolvedWritingItem[]): ResolvedWritingItem[] {
  const curation = SECTION_CURATION[tab];
  const feature = lookupItems(items, [curation.feature])[0] ?? items[0];
  const leftItems = lookupItems(items, curation.left);
  const usedInSection = new Set([itemId(feature), ...leftItems.map((item) => itemId(item))]);

  return [
    feature,
    ...leftItems.filter((item) => itemId(item) !== itemId(feature)),
    ...items.filter((item) => !usedInSection.has(itemId(item)))
  ];
}

export function WritingFrontPage({
  essaysItems,
  scienceItems,
  narrativeItems,
  substackUrl = ""
}: WritingFrontPageProps) {
  const allItems = [...essaysItems, ...scienceItems, ...narrativeItems];

  const homeFeature = lookupItems(allItems, [HOME_FEATURE_KEY])[0] ?? allItems[0];
  const homeLeft = lookupItems(allItems, HOME_LEFT_KEYS);
  const usedOnHome = new Set([itemId(homeFeature), ...homeLeft.map((item) => itemId(item))]);
  const homeRail = remainingItems(allItems, usedOnHome, HOME_RAIL_KEYS).slice(0, 6);
  const essayOrderedItems = buildOrderedSectionItems("essays", essaysItems);
  const scienceOrderedItems = buildOrderedSectionItems("science", scienceItems);
  const narrativeOrderedItems = buildOrderedSectionItems("narrative", narrativeItems);

  return (
    <section className="writing-archive-paper mx-auto w-full max-w-[76rem] px-4 pb-6 pt-1 md:px-8 md:pb-10 md:pt-2">
      <div id="writing-tab-shell" data-active-tab="home" className="writing-tab-shell relative z-10">
        <header className="writing-archive-header mb-4 md:mb-5">
          <div className="relative px-1 pb-1 text-center">
            {substackUrl ? (
              <a
                href={substackUrl}
                target="_blank"
                rel="noreferrer"
                className="annotation-link md:absolute md:right-0 md:top-1/2 md:-translate-y-1/2"
              >
                Visit Substack
              </a>
            ) : null}
            <h1 className="font-semibold tracking-[-0.05em] text-text text-[clamp(2.65rem,6vw,5rem)]">Writing</h1>
          </div>
          <WritingTabStrip />
        </header>

        <div className="writing-tab-panels pb-4 pt-2 md:pb-8">
          <section className="writing-tab-panel writing-tab-panel-home">
            <FrontLayout
              feature={homeFeature}
              leftItems={homeLeft}
              railItems={homeRail}
              railTitle="More Writing"
            />
          </section>

          <section id="essays" className="writing-tab-panel">
            <TopicListView title={sectionTitle("essays")} items={essayOrderedItems} />
          </section>

          <section id="science" className="writing-tab-panel">
            <TopicListView title={sectionTitle("science")} items={scienceOrderedItems} />
          </section>

          <section id="narrative" className="writing-tab-panel">
            <TopicListView title={sectionTitle("narrative")} items={narrativeOrderedItems} />
          </section>
        </div>
      </div>
    </section>
  );
}

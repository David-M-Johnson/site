"use client";

import { useState } from "react";
import { PageIntro } from "../page-intro";
import type { NowItem, NowPageData } from "../../lib/now-types";

type ModuleKey = "reading" | "listening" | "workingOn";

type IllustrationProps = {
  activeIndex: number | null;
  items: NowItem[];
  onHoverIndex?: (index: number) => void;
  onSelectIndex?: (index: number) => void;
  onLeave?: () => void;
};

type ModuleConfig = {
  key: ModuleKey;
  title: string;
  description: string;
  items: NowItem[];
  Illustration: (props: IllustrationProps) => JSX.Element;
  layoutClass?: string;
};

type NowStatusBoardProps = {
  data: NowPageData;
};

type WorkingOnDomain = "physics" | "engineering" | "learning";

type WorkingOnMeta = {
  domain: WorkingOnDomain;
  tag: string;
  activityLabel?: string;
  activityValue?: number;
};

function toSpineLabel(value: string): string {
  const clean = value.replace(/\s+/g, " ").trim();
  if (clean.length <= 28) return clean;
  return `${clean.slice(0, 25)}...`;
}

function toIndex(index: number | null, length: number): number {
  if (length <= 0) return 0;
  if (index === null || Number.isNaN(index)) return 0;
  return ((index % length) + length) % length;
}

function getWorkingOnMeta(item: NowItem): WorkingOnMeta {
  const haystack = `${item.title} ${item.context ?? ""} ${item.note ?? ""}`.toLowerCase();

  if (/(fusion|plasma|power plant)/.test(haystack)) {
    return {
      domain: "physics",
      tag: "Fusion",
      activityLabel: "Technical study",
      activityValue: 68
    };
  }

  if (/(operations research|optimization|meng|engineering design)/.test(haystack)) {
    return {
      domain: "engineering",
      tag: "Optimization",
      activityLabel: "In progress",
      activityValue: 74
    };
  }

  if (/(poetry|poem|memorization|memorizing)/.test(haystack)) {
    return {
      domain: "learning",
      tag: "Poetry",
      activityLabel: "New practice",
      activityValue: 42
    };
  }

  if (/(learning|history|civilization|literature|texts|curriculum)/.test(haystack)) {
    return {
      domain: "learning",
      tag: "Learning",
      activityLabel: "Long arc",
      activityValue: 38
    };
  }

  if (/(ai|pipeline|software|retrieval|ux|engineering project|notes)/.test(haystack)) {
    return {
      domain: "engineering",
      tag: "Software",
      activityLabel: "Active build",
      activityValue: 76
    };
  }

  return {
    domain: "physics",
    tag: "Physics",
    activityLabel: "In motion",
    activityValue: 88
  };
}

function getWorkingOnTone(domain: WorkingOnDomain): { shell: React.CSSProperties; chip: React.CSSProperties } {
  switch (domain) {
    case "physics":
      return {
        shell: {
          background: "color-mix(in srgb, var(--accent) 20%, var(--surface) 80%)",
          borderColor: "color-mix(in srgb, var(--accent-ink) 28%, var(--border) 72%)",
          color: "color-mix(in srgb, var(--accent-ink) 72%, var(--text) 28%)"
        },
        chip: {
          background: "color-mix(in srgb, var(--accent) 15%, var(--surface) 85%)",
          borderColor: "color-mix(in srgb, var(--accent-ink) 32%, transparent)",
          color: "color-mix(in srgb, var(--accent-ink) 70%, var(--text) 30%)"
        }
      };
    case "engineering":
      return {
        shell: {
          background: "color-mix(in srgb, var(--surface-2) 68%, #d8c1a1 32%)",
          borderColor: "color-mix(in srgb, var(--accent-ink) 22%, var(--border) 78%)",
          color: "color-mix(in srgb, var(--text) 78%, var(--accent-ink) 22%)"
        },
        chip: {
          background: "color-mix(in srgb, var(--surface-2) 62%, #ecd7bf 38%)",
          borderColor: "color-mix(in srgb, var(--accent-ink) 26%, transparent)",
          color: "color-mix(in srgb, var(--text) 86%, var(--accent-ink) 14%)"
        }
      };
    case "learning":
      return {
        shell: {
          background: "color-mix(in srgb, #dce5d2 56%, var(--surface) 44%)",
          borderColor: "color-mix(in srgb, #6d7f5f 34%, var(--border) 66%)",
          color: "color-mix(in srgb, #556349 72%, var(--text) 28%)"
        },
        chip: {
          background: "color-mix(in srgb, #dce5d2 52%, var(--surface) 48%)",
          borderColor: "color-mix(in srgb, #6d7f5f 32%, transparent)",
          color: "color-mix(in srgb, #556349 72%, var(--text) 28%)"
        }
      };
  }
}

function workbenchCardTag(domain: WorkingOnDomain): string {
  switch (domain) {
    case "physics":
      return "PHYS";
    case "learning":
      return "READ";
    default:
      return "MAKE";
  }
}

function WorkingOnIcon({ domain, className = "h-5 w-5" }: { domain: WorkingOnDomain; className?: string }) {
  const iconClassName = className;

  if (domain === "physics") {
    return (
      <svg viewBox="0 0 24 24" className={iconClassName} fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="2.3" fill="currentColor" fillOpacity="0.24" stroke="currentColor" strokeWidth="1.5" />
        <path d="M4.5 12c2.1-3.8 4.6-5.7 7.5-5.7s5.4 1.9 7.5 5.7c-2.1 3.8-4.6 5.7-7.5 5.7S6.6 15.8 4.5 12Z" stroke="currentColor" strokeWidth="1.5" />
        <path d="M8.2 5.3c3.6.9 5.8 2.6 6.7 5.1.9 2.4.1 5.3-2.2 8.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }

  if (domain === "learning") {
    return (
      <svg viewBox="0 0 24 24" className={iconClassName} fill="none" aria-hidden="true">
        <path d="M5.5 6.5A2.5 2.5 0 0 1 8 4h8.5v15.2H8.4c-1.2 0-2.2.3-2.9.8V6.5Z" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.5" />
        <path d="M16.5 4h.2A2.8 2.8 0 0 1 19.5 6.8V20a4 4 0 0 0-3-.8" stroke="currentColor" strokeWidth="1.5" />
        <path d="M8.8 8.1h5.2M8.8 11.2h4.4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" className={iconClassName} fill="none" aria-hidden="true">
      <path d="M5 8.5h14v7H5z" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.5" />
      <path d="M8.2 19.2h7.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M10 8.5V6.8A1.8 1.8 0 0 1 11.8 5h.4A1.8 1.8 0 0 1 14 6.8v1.7" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="12" cy="12" r="1.8" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

function BookshelfIllustration({ activeIndex, items, onSelectIndex }: IllustrationProps) {
  const stackCount = 5;
  const activeSlot = activeIndex === null ? null : activeIndex % stackCount;
  const labels = Array.from({ length: stackCount }).map((_, index) => {
    const fallback = `Reading ${index + 1}`;
    const title = items[index % Math.max(1, items.length)]?.title ?? fallback;
    return toSpineLabel(title);
  });
  const bookPositions = [
    { x: 30, y: 126, w: 252, h: 30, r: -0.15 },
    { x: 36, y: 96, w: 246, h: 30, r: 0.1 },
    { x: 42, y: 66, w: 240, h: 30, r: -0.1 },
    { x: 48, y: 36, w: 234, h: 30, r: 0.12 },
    { x: 54, y: 6, w: 228, h: 30, r: -0.12 }
  ];
  const spineFills = [
    "#8a4f3d",
    "#5a4159",
    "#9a6a44",
    "#6b4742",
    "#3f5c4d"
  ];

  return (
    <svg
      viewBox="0 0 360 180"
      className="mx-auto h-64 w-full max-w-[440px] shrink-0"
      aria-hidden="true"
      role="img"
    >
      <defs>
        <linearGradient id="shelfWoodNow" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#4b3328" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#2f201a" stopOpacity="0.5" />
        </linearGradient>
        <linearGradient id="bookEdgeNow" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#f1e3cb" stopOpacity="0.76" />
          <stop offset="100%" stopColor="#c7aa7e" stopOpacity="0.38" />
        </linearGradient>
        <linearGradient id="bookBookmarkNow" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#ead9bc" />
          <stop offset="100%" stopColor="#caa36f" />
        </linearGradient>
      </defs>

      <rect x="6" y="154" width="348" height="14" rx="7" fill="url(#shelfWoodNow)" />

      {labels.map((label, index) => {
        const book = bookPositions[index];
        if (!book) return null;
        const isActive = activeSlot === index;
        const bookX = book.x + (isActive ? -27 : 0);
        return (
          <g
            key={`book-${index}`}
            transform={`rotate(${book.r} ${bookX + book.w / 2} ${book.y + book.h / 2})`}
            role="button"
            tabIndex={0}
            aria-label={`Show note for ${label}`}
            style={{ cursor: "pointer", outline: "none", WebkitTapHighlightColor: "transparent" }}
            onMouseDown={(event) => {
              event.preventDefault();
            }}
            onClick={() => onSelectIndex?.(index)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onSelectIndex?.(index);
              }
            }}
          >
            <rect
              x={bookX + 2}
              y={book.y + book.h + 1}
              width={book.w}
              height="4"
              rx="2"
              fill="var(--text)"
              fillOpacity="0.14"
            />
            <rect
              x={bookX}
              y={book.y}
              width={book.w}
              height={book.h}
              rx="4"
              fill={spineFills[index]}
              fillOpacity="0.92"
              stroke="var(--text)"
              strokeOpacity="0.34"
            />
            <rect x={bookX + book.w - 5} y={book.y + 1} width="4" height={book.h - 2} rx="2" fill="url(#bookEdgeNow)" />
            <rect x={bookX + 8} y={book.y + 2} width={Math.max(22, book.w * 0.22)} height="2" rx="1" fill="#d2b68a" fillOpacity="0.5" />
            <rect x={bookX + 8} y={book.y + book.h - 4} width={Math.max(20, book.w * 0.2)} height="1.5" rx="0.8" fill="#d2b68a" fillOpacity="0.45" />
            {index % 2 === 0 ? (
              <rect x={bookX + book.w - 16} y={book.y - 3} width="5" height="9" rx="1.2" fill="url(#bookBookmarkNow)" fillOpacity="0.8" />
            ) : null}
            <text
              x={bookX + 14}
              y={book.y + book.h * 0.68}
              fontSize="10.5"
              fontWeight={700}
              fill="#ead6af"
              style={{ letterSpacing: "0.025em" }}
            >
              {label}
            </text>
          </g>
        );
      })}

      <g transform="translate(290 80)">
        <ellipse cx="26" cy="80" rx="30" ry="10" fill="var(--text)" fillOpacity="0.18" />
        <path d="M12 14 C12 2 28 2 28 14" fill="none" stroke="var(--text)" strokeOpacity="0.28" strokeWidth="2.2" />
        <path d="M25 12 C25 0 40 0 40 12" fill="none" stroke="var(--text)" strokeOpacity="0.22" strokeWidth="2" />
        <rect x="0" y="18" width="54" height="60" rx="9" fill="#efe5d8" stroke="var(--text)" strokeOpacity="0.52" />
        <rect x="4" y="24" width="46" height="11" rx="5.5" fill="#6f4a3b" fillOpacity="0.9" />
        <path d="M54 26 C64 26 64 70 54 70" fill="none" stroke="var(--text)" strokeOpacity="0.56" strokeWidth="4.2" />
        <path d="M55 32 C60 32 60 64 55 64" fill="none" stroke="#efe5d8" strokeOpacity="0.92" strokeWidth="2.2" />
      </g>
    </svg>
  );
}

function RecordPlayerIllustration({ onLeave }: IllustrationProps) {
  return (
    <svg
      viewBox="120 0 240 220"
      className="now-mobile-art-width mx-auto h-80 w-[340px] max-w-full shrink-0"
      aria-hidden="true"
      role="img"
      onMouseLeave={onLeave}
    >
      <defs>
        <linearGradient id="turntableWoodNow" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#c66f4f" />
          <stop offset="58%" stopColor="#9f4f34" />
          <stop offset="100%" stopColor="#7f3d29" />
        </linearGradient>
        <linearGradient id="turntableWoodInsetNow" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#7a3423" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#5d281b" stopOpacity="0.94" />
        </linearGradient>
        <radialGradient id="turntableVinylNow" cx="44%" cy="44%" r="68%">
          <stop offset="0%" stopColor="#303030" />
          <stop offset="65%" stopColor="#151515" />
          <stop offset="100%" stopColor="#070707" />
        </radialGradient>
        <linearGradient id="turntableArmNow" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#eceaea" />
          <stop offset="100%" stopColor="#bcc0c6" />
        </linearGradient>
      </defs>

      <g transform="translate(65 -56)">
        <rect x="98" y="56" width="154" height="130" rx="2" fill="url(#turntableWoodNow)" stroke="#6d2e1e" strokeOpacity="0.9" />
        <rect x="106" y="64" width="138" height="114" rx="1.5" fill="url(#turntableWoodInsetNow)" stroke="#3c1c14" strokeOpacity="0.72" />
        <rect x="210" y="72" width="31" height="100" rx="4" fill="#bab9b7" stroke="#625043" strokeOpacity="0.5" />
        <rect x="214" y="147" width="18" height="3.6" rx="1.2" fill="#3d3128" />
        <rect x="214" y="154" width="14" height="3.6" rx="1.2" fill="#3d3128" />
        <circle cx="171" cy="121" r="44" fill="#090909" stroke="#232323" strokeOpacity="0.8" />
        <g>
          <animateTransform attributeName="transform" type="rotate" from="0 171 121" to="360 171 121" dur="1.5s" repeatCount="indefinite" />
          <circle cx="171" cy="121" r="40" fill="url(#turntableVinylNow)" />
          <circle
            cx="171"
            cy="121"
            r="35"
            fill="none"
            stroke="#9b968e"
            strokeOpacity="0.4"
            strokeWidth="1.25"
            strokeDasharray="88 42 56 34"
            strokeDashoffset="-27"
            strokeLinecap="round"
          />
          <circle
            cx="171"
            cy="121"
            r="30"
            fill="none"
            stroke="#9b968e"
            strokeOpacity="0.34"
            strokeWidth="1.1"
            strokeDasharray="74 38 44 32"
            strokeDashoffset="19"
            strokeLinecap="round"
          />
          <circle
            cx="171"
            cy="121"
            r="24"
            fill="none"
            stroke="#9b968e"
            strokeOpacity="0.29"
            strokeWidth="0.98"
            strokeDasharray="58 28 35 30"
            strokeDashoffset="-13"
            strokeLinecap="round"
          />
        </g>
        <circle cx="171" cy="121" r="11.5" fill="#ffb116" />
        <circle cx="171" cy="121" r="1.9" fill="#141414" />

        <rect x="220" y="82" width="17" height="14" rx="2.8" fill="#777a7f" stroke="#4f5358" strokeOpacity="0.9" />
        <circle cx="228.5" cy="89" r="3.5" fill="#555b61" />
        <path d="M228.5 89 L220 103" fill="none" stroke="url(#turntableArmNow)" strokeWidth="3.8" strokeLinecap="round" />
        <path d="M220 103 L188 120" fill="none" stroke="url(#turntableArmNow)" strokeWidth="3.6" strokeLinecap="round" />
        <rect x="183.8" y="118.2" width="8.6" height="5.3" rx="1.3" fill="#ece3cf" stroke="#6b5d4a" strokeOpacity="0.72" transform="rotate(-26 183.8 118.2)" />
      </g>
    </svg>
  );
}

function WorkbenchIllustration({ activeIndex, items, onSelectIndex }: IllustrationProps) {
  const slots = Math.max(3, Math.min(3, items.length || 3));
  const activeSlot = activeIndex === null ? null : activeIndex % slots;
  const cards = Array.from({ length: slots }).map((_, index) => {
    const item = items[index % Math.max(1, items.length)];
    const meta = item ? getWorkingOnMeta(item) : { domain: "engineering" as WorkingOnDomain, tag: "Project" };
    return {
      title: item?.title ?? `Project ${index + 1}`,
      tag: workbenchCardTag(meta.domain),
      meta
    };
  });
  const cardPositions = [
    { x: 18, y: 56, w: 42, h: 32, rotate: -2.5 },
    { x: 67, y: 51, w: 44, h: 34, rotate: 1.6 },
    { x: 119, y: 57, w: 42, h: 32, rotate: -1.8 }
  ];

  return (
    <svg viewBox="0 0 360 220" className="mx-auto h-64 w-full max-w-[440px] shrink-0" aria-hidden="true" role="img">
      <defs>
        <linearGradient id="deskWoodNow" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#d9b18c" />
          <stop offset="56%" stopColor="#c88f67" />
          <stop offset="100%" stopColor="#a66546" />
        </linearGradient>
        <linearGradient id="deskInsetNow" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#f4e6d3" stopOpacity="0.56" />
          <stop offset="100%" stopColor="#cf9a72" stopOpacity="0.24" />
        </linearGradient>
        <linearGradient id="laptopShellNow" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#f2ece4" />
          <stop offset="100%" stopColor="#d6c8b8" />
        </linearGradient>
        <linearGradient id="screenNow" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#574138" />
          <stop offset="100%" stopColor="#362922" />
        </linearGradient>
        <linearGradient id="notebookNow" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#f6eedc" />
          <stop offset="100%" stopColor="#ead9b8" />
        </linearGradient>
        <radialGradient id="mugTeaNow" cx="45%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#d18f61" />
          <stop offset="100%" stopColor="#9a5d3f" />
        </radialGradient>
      </defs>

      <ellipse cx="180" cy="196" rx="138" ry="10" fill="var(--text)" fillOpacity="0.09" />
      <rect x="22" y="34" width="316" height="156" rx="30" fill="url(#deskWoodNow)" stroke="#8d5a3f" strokeOpacity="0.34" />
      <rect x="32" y="44" width="296" height="136" rx="24" fill="url(#deskInsetNow)" />

      <g transform="translate(44 66)">
        <g transform="rotate(-6 38 50)">
          <rect x="0" y="12" width="74" height="92" rx="10" fill="url(#notebookNow)" stroke="#aa8b68" strokeOpacity="0.42" />
          <rect x="10" y="0" width="50" height="14" rx="7" fill="#7c6152" fillOpacity="0.88" />
          <path d="M14 36h42M14 52h48M14 68h44M14 84h50" stroke="#c6ab88" strokeWidth="3.2" strokeLinecap="round" strokeOpacity="0.82" />
          <circle cx="58" cy="86" r="10" fill="#cf8d60" fillOpacity="0.2" />
        </g>

        <g transform="translate(94 2)">
          <ellipse cx="92" cy="120" rx="92" ry="10" fill="var(--text)" fillOpacity="0.08" />
          <rect x="0" y="0" width="184" height="116" rx="16" fill="url(#laptopShellNow)" stroke="#8d7968" strokeOpacity="0.6" />
          <rect x="12" y="12" width="160" height="90" rx="12" fill="url(#screenNow)" stroke="#261d19" strokeOpacity="0.64" />
          <circle cx="92" cy="8" r="2.4" fill="#b9a596" />
          <rect x="20" y="104" width="144" height="8" rx="4" fill="#e8ddd0" fillOpacity="0.68" />
          <rect x="-10" y="116" width="204" height="18" rx="9" fill="#ddd0c0" stroke="#937f6d" strokeOpacity="0.48" />
          <path d="M66 124h52" stroke="#b7a395" strokeWidth="3" strokeLinecap="round" />

          <path d="M30 38h92M30 51h74M30 64h56" stroke="#aa9385" strokeWidth="3" strokeLinecap="round" strokeOpacity="0.22" />

          {cards.map((card, index) => {
            const position = cardPositions[index];
            const isActive = activeSlot === index;
            const cardColor =
              card.meta.domain === "physics" ? "#c98c67" : card.meta.domain === "learning" ? "#b8c59d" : "#d8b48c";
            return (
              <g
                key={`work-card-${index}`}
                transform={`translate(${position.x} ${position.y}) rotate(${position.rotate})`}
                role="button"
                tabIndex={0}
                aria-label={`Show note for ${card.title}`}
                style={{ cursor: "pointer", outline: "none", WebkitTapHighlightColor: "transparent" }}
                onMouseDown={(event) => {
                  event.preventDefault();
                }}
                onClick={() => onSelectIndex?.(index)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onSelectIndex?.(index);
                  }
                }}
              >
                <rect
                  x="0"
                  y="0"
                  width={position.w}
                  height={position.h}
                  rx="9"
                  fill={cardColor}
                  fillOpacity={isActive ? "0.95" : "0.8"}
                  stroke="#f8efe4"
                  strokeOpacity={isActive ? "0.88" : "0.54"}
                />
                <rect x="8" y="7" width="10" height="10" rx="3" fill="#f7efe3" fillOpacity="0.95" />
                <rect x="22" y="8" width={Math.max(11, position.w - 28)} height="3.5" rx="1.75" fill="#f8efe3" fillOpacity="0.78" />
                <rect x="22" y="15" width={Math.max(9, position.w - 34)} height="3" rx="1.5" fill="#f8efe3" fillOpacity="0.56" />
                <text x="8" y={position.h - 8} fontSize="6.7" fontWeight={700} fill="#fdf6eb" style={{ letterSpacing: "0.12em" }}>
                  {card.tag}
                </text>
              </g>
            );
          })}
        </g>

        <g transform="translate(262 74)">
          <ellipse cx="20" cy="54" rx="18" ry="6" fill="var(--text)" fillOpacity="0.1" />
          <circle cx="18" cy="36" r="18" fill="#f4eee5" stroke="#8d7462" strokeOpacity="0.42" />
          <circle cx="18" cy="36" r="12.5" fill="url(#mugTeaNow)" />
          <path d="M35 29c8 0 8 14 0 14" fill="none" stroke="#f4eee5" strokeWidth="4.5" strokeOpacity="0.92" />
          <path d="M10 12c0-6 6-6 6 0M21 10c0-5 5-5 5 0" fill="none" stroke="#f0dcc7" strokeWidth="2" strokeLinecap="round" />
        </g>
      </g>
    </svg>
  );
}

type ModuleCardProps = {
  module: ModuleConfig;
  activeIndex: number | null;
  expandedWorkingId?: string | null;
  selectedListeningId?: string | null;
  expandedListeningId?: string | null;
  onActiveChange: (module: ModuleKey, index: number | null) => void;
  onToggleExpanded: (module: ModuleKey, item: NowItem) => void;
  className?: string;
};

function ModuleCard({
  module,
  activeIndex,
  expandedWorkingId,
  selectedListeningId,
  expandedListeningId,
  onActiveChange,
  onToggleExpanded,
  className
}: ModuleCardProps) {
  const isReadingModule = module.key === "reading";
  const isListeningModule = module.key === "listening";
  const isWorkingModule = module.key === "workingOn";
  const hideStatusTag = module.key === "listening" || module.key === "workingOn";
  const currentIndex = toIndex(activeIndex, module.items.length || 1);
  const activeItem = module.items[currentIndex] ?? null;
  const listeningItem =
    isListeningModule
      ? module.items.find((item) => item.id === selectedListeningId) ?? module.items[0] ?? null
      : null;
  const columnDividerStyle =
    module.key === "listening" || module.key === "workingOn"
      ? { borderColor: "color-mix(in srgb, #3d2b1f 46%, transparent)" }
      : undefined;

  return (
    <article className={className ?? ""} style={columnDividerStyle}>
      {isReadingModule ? (
        <div className="flex flex-col">
          <h2 className="text-center text-2xl font-semibold leading-[1.06] tracking-tight text-text md:text-[2.1rem]">{module.title}</h2>
          <div className="mt-0 shrink-0">
            <h3 className="mb-4 mt-4 text-center text-lg font-semibold text-text">Pick from my shelf</h3>
            <module.Illustration
              activeIndex={activeIndex}
              items={module.items}
              onSelectIndex={(index) => onActiveChange(module.key, index)}
            />
          </div>
          <div className="mt-1 rounded-xl bg-surface/28 px-4 py-4 text-center" role="status" aria-live="polite">
            {activeItem ? (
              <div className="space-y-2">
                <p className="text-xl font-semibold text-text">{activeItem.title}</p>
                {activeItem.context ? <p className="text-base leading-7 text-muted">{activeItem.context}</p> : null}
                {activeItem.note ? <p className="whitespace-pre-line text-base leading-7 text-text">{activeItem.note}</p> : null}
                {typeof activeItem.progress === "number" ? (
                  <div className="pt-1">
                    <div className="mb-1 flex items-center justify-between">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">Progress</p>
                      <p className="text-xs font-semibold text-accent-ink">{activeItem.progress}%</p>
                    </div>
                    <div
                      className="h-2.5 overflow-hidden rounded-full border border-border/65"
                      style={{ background: "color-mix(in srgb, var(--surface-2) 62%, white 38%)" }}
                    >
                      <div
                        className="h-full rounded-full transition-[width] duration-500 ease-out"
                        style={{
                          width: `${activeItem.progress}%`,
                          background:
                            "linear-gradient(90deg, color-mix(in srgb, var(--accent) 92%, var(--text) 8%) 0%, color-mix(in srgb, var(--accent-ink) 78%, var(--surface-2) 22%) 100%)"
                        }}
                      />
                    </div>
                  </div>
                ) : null}
              </div>
            ) : (
              <p className="text-base leading-7 text-muted">
                Add reading entries in <code>apps/web/content/now.md</code>.
              </p>
            )}
            <ul className="sr-only">
              {module.items.map((item) => (
                <li key={`reading-sr-${item.id}`}>
                  {item.title}. {item.note || item.context || ""}
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : isListeningModule ? (
        <div className="flex flex-col">
          <h2 className="text-center text-2xl font-semibold leading-[1.06] tracking-tight text-text md:text-[2.1rem]">{module.title}</h2>
          <div className="mt-16 shrink-0 md:mt-16">
            <div className="now-mobile-art-width mx-auto flex w-[340px] max-w-full flex-col items-center">
              <module.Illustration
                activeIndex={activeIndex}
                items={module.items}
                onHoverIndex={(index) => onActiveChange(module.key, index)}
                onSelectIndex={(index) => onActiveChange(module.key, index)}
                onLeave={() => onActiveChange(module.key, null)}
              />
              <div className="mt-0 flex h-[246px] w-[260px] flex-col items-center lg:-mt-28">
                <p className="w-full text-center text-xs font-semibold uppercase tracking-[0.11em] text-muted">Now Playing</p>
                <div className="mt-2 h-[208px] w-[208px]">
                  {listeningItem?.image ? (
                    <img
                      src={listeningItem.image}
                      alt={`${listeningItem.title} cover`}
                      className="h-full w-full rounded-lg object-cover shadow-sm"
                      loading="lazy"
                    />
                  ) : (
                    <div
                      className="h-full w-full rounded-lg p-2 shadow-sm"
                      style={{ backgroundImage: "linear-gradient(150deg, var(--accent) 0%, var(--surface-2) 45%, var(--text) 100%)" }}
                    >
                      <div className="flex h-full w-full flex-col justify-end rounded-[8px] bg-surface/40 p-3">
                        <p className="max-h-[4.1rem] overflow-hidden text-base font-semibold leading-tight text-text">
                          {listeningItem?.title ?? "Untitled"}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="min-w-0">
            <ul className="mt-0 space-y-2">
              {module.items.length === 0 ? (
                <li className="px-1 py-2 text-center text-base leading-7 text-muted">
                  No updates in this section yet. Add items in <code>apps/web/content/now.md</code>.
                </li>
              ) : null}

              {module.items.map((item, index) => {
                const isExpanded = expandedListeningId === item.id;

                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      className="w-full rounded-md px-1 py-0.5 text-center transition hover:bg-surface/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70 motion-reduce:transition-none"
                      onClick={() => {
                        onActiveChange(module.key, index);
                        onToggleExpanded(module.key, item);
                      }}
                      aria-expanded={isExpanded}
                    >
                      <p className="text-base font-semibold leading-7 text-text md:text-xl">{item.title}</p>
                      {item.context ? <p className="mt-0.5 text-base leading-7 text-muted">{item.context}</p> : null}
                    </button>

                    {isExpanded ? (
                      <div className="mt-1 px-3 py-2 text-center text-base leading-7 text-text">
                        {item.note ? <p>{item.note}</p> : null}
                        {item.link ? (
                          <a
                            href={item.link}
                            className="mt-1 inline-flex items-center gap-1 text-base font-semibold text-accent-ink underline decoration-accent/60 underline-offset-2"
                            target={item.link.startsWith("http") ? "_blank" : undefined}
                            rel={item.link.startsWith("http") ? "noreferrer" : undefined}
                          >
                            Open link
                          </a>
                        ) : null}
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      ) : isWorkingModule ? (
        <div className="flex flex-col">
          <div className="min-w-0">
            <h2 className="text-center text-2xl font-semibold leading-[1.06] tracking-tight text-text md:text-[2.1rem]">{module.title}</h2>
          </div>
          <div className="mt-6 shrink-0">
            <module.Illustration
              activeIndex={activeIndex}
              items={module.items}
              onHoverIndex={(index) => onActiveChange(module.key, index)}
              onSelectIndex={(index) => onActiveChange(module.key, index)}
              onLeave={() => onActiveChange(module.key, null)}
            />
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="min-w-0">
            <h2 className="text-center text-2xl font-semibold leading-[1.06] tracking-tight text-text md:text-[2.1rem]">{module.title}</h2>
            {module.description ? <p className="mt-2 text-center text-base leading-7 text-muted md:text-lg">{module.description}</p> : null}
          </div>
          <div className="shrink-0">
            <module.Illustration
              activeIndex={activeIndex}
              items={module.items}
              onHoverIndex={(index) => onActiveChange(module.key, index)}
              onSelectIndex={(index) => onActiveChange(module.key, index)}
              onLeave={() => onActiveChange(module.key, null)}
            />
          </div>
        </div>
      )}

      {!isReadingModule && !isListeningModule ? (
        <ul
          className={`${module.key === "workingOn" ? "mt-4" : "mt-2"} space-y-2`}
          onMouseLeave={() => onActiveChange(module.key, null)}
        >
        {module.items.length === 0 ? (
          <li className="px-1 py-2 text-center text-base leading-7 text-muted">
            No updates in this section yet. Add items in <code>apps/web/content/now.md</code>.
          </li>
        ) : null}

        {module.items.map((item, index) => {
          const isExpanded = module.key === "workingOn" ? expandedWorkingId === item.id : false;

          return (
            <li key={item.id}>
              <button
                type="button"
                className="w-full rounded-md px-1 py-0.5 text-center transition hover:bg-surface/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70 motion-reduce:transition-none"
                onMouseEnter={() => onActiveChange(module.key, index)}
                onFocus={() => onActiveChange(module.key, index)}
                onClick={() => {
                  onActiveChange(module.key, index);
                  onToggleExpanded(module.key, item);
                }}
                aria-expanded={isExpanded}
              >
                <div className="flex items-center justify-center gap-2">
                  <p className="text-base font-semibold leading-7 text-text md:text-xl">{item.title}</p>
                  {!hideStatusTag && item.status ? (
                    <span className="rounded-full border border-border/60 bg-surface-2 px-2 py-0.5 text-xs font-semibold uppercase tracking-[0.08em] text-muted">
                      {item.status}
                    </span>
                  ) : null}
                </div>
                {item.context ? <p className="mt-0.5 text-base leading-7 text-muted">{item.context}</p> : null}
              </button>

              {isExpanded ? (
                <div className="mt-1 px-3 py-2 text-center text-base leading-7 text-text">
                  {item.note ? <p>{item.note}</p> : <p className="text-muted">No note yet.</p>}
                  {item.link ? (
                    <a
                      href={item.link}
                      className="mt-1 inline-flex items-center gap-1 text-base font-semibold text-accent-ink underline decoration-accent/60 underline-offset-2"
                      target={item.link.startsWith("http") ? "_blank" : undefined}
                      rel={item.link.startsWith("http") ? "noreferrer" : undefined}
                    >
                      Open link
                    </a>
                  ) : null}
                </div>
              ) : null}
            </li>
          );
        })}
        </ul>
      ) : null}
    </article>
  );
}

export function NowStatusBoard({ data }: NowStatusBoardProps) {
  const [activeByModule, setActiveByModule] = useState<Record<ModuleKey, number | null>>({
    reading: data.reading.length > 0 ? 4 : null,
    listening: data.listening.length > 0 ? 0 : null,
    workingOn: null
  });
  const [selectedListeningId, setSelectedListeningId] = useState<string | null>(data.listening[0]?.id ?? null);
  const [expandedListeningId, setExpandedListeningId] = useState<string | null>(null);
  const [expandedWorkingId, setExpandedWorkingId] = useState<string | null>(null);

  const modules: ModuleConfig[] = [
    {
      key: "reading",
      title: "What I’m Reading",
      description: "Books and notes shaping how I think right now.",
      items: data.reading,
      Illustration: BookshelfIllustration,
      layoutClass: "lg:col-span-1 lg:pr-6"
    },
    {
      key: "listening",
      title: "What’s Playing",
      description: "",
      items: data.listening,
      Illustration: RecordPlayerIllustration,
      layoutClass: "lg:col-span-1 lg:border-l lg:px-6"
    },
    {
      key: "workingOn",
      title: "What I’m Working On",
      description: "",
      items: data.workingOn,
      Illustration: WorkbenchIllustration,
      layoutClass: "lg:col-span-1 lg:border-l lg:pl-6"
    }
  ];

  const handleActiveChange = (module: ModuleKey, index: number | null) => {
    setActiveByModule((previous) => ({ ...previous, [module]: index }));
  };

  const handleToggleExpanded = (module: ModuleKey, item: NowItem) => {
    if (module === "listening") {
      setSelectedListeningId(item.id);
      setExpandedListeningId((previous) => (previous === item.id ? null : item.id));
      return;
    }
    if (module === "workingOn") {
      setExpandedWorkingId((previous) => (previous === item.id ? null : item.id));
    }
  };

  return (
    <section className="page-shell mx-auto w-full px-3 pb-6 sm:px-5 md:px-8 md:pb-10">
      <PageIntro
        align="center"
        className="home-section-intro"
        title="Now"
        description={data.shortSummary}
      />

      <div className="home-section-content mt-8 grid gap-8 md:mt-10 lg:grid-cols-3 lg:items-start">
        {modules.map((module) => (
          <ModuleCard
            key={module.key}
            module={module}
            activeIndex={activeByModule[module.key]}
            expandedWorkingId={expandedWorkingId}
            selectedListeningId={selectedListeningId}
            expandedListeningId={expandedListeningId}
            onActiveChange={handleActiveChange}
            onToggleExpanded={handleToggleExpanded}
            className={module.layoutClass}
          />
        ))}
      </div>
    </section>
  );
}

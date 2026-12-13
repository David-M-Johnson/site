import fs from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";
import type { ArchiveItem, NowItem, NowPageData } from "./now-types";

type MutableNowItem = {
  title: string;
  context?: string;
  status?: string;
  note?: string;
  link?: string;
  image?: string;
  progress?: number;
};

type MutableArchiveItem = {
  title: string;
  labels: string[];
  context?: string;
  note?: string;
  when?: string;
  link?: string;
};

function toSlug(value: string): string {
  const normalized = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return normalized || "item";
}

function normalizeHeading(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .trim();
}

function stripMarkdownInline(value: string): string {
  return value
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1")
    .replace(/[`*_~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeNote(value: string): string {
  return stripMarkdownInline(value).replace(/\\n/g, "\n");
}

function normalizeDate(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) {
    return value.trim();
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  return null;
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch (_error) {
    return false;
  }
}

async function resolveNowPath(): Promise<string> {
  const fromEnv = process.env.DAVID_WEB_NOW_PATH?.trim();
  const candidates = [
    fromEnv,
    path.resolve(process.cwd(), "content", "now.md"),
    path.resolve(process.cwd(), "apps", "web", "content", "now.md"),
    path.resolve(process.cwd(), "corpus", "identity", "now.md"),
    path.resolve(process.cwd(), "..", "..", "corpus", "identity", "now.md")
  ].filter((value): value is string => Boolean(value));

  for (const candidate of candidates) {
    if (await fileExists(candidate)) {
      return candidate;
    }
  }

  throw new Error("Could not find now.md. Expected apps/web/content/now.md or corpus/identity/now.md");
}

function splitSections(markdown: string): Map<string, string> {
  const matches = Array.from(markdown.matchAll(/^##\s+(.+)$/gm));
  const sections = new Map<string, string>();

  for (let index = 0; index < matches.length; index += 1) {
    const match = matches[index];
    const next = matches[index + 1];
    const heading = normalizeHeading(match[1] || "");
    const start = (match.index ?? 0) + match[0].length;
    const end = next?.index ?? markdown.length;
    const content = markdown.slice(start, end).trim();
    sections.set(heading, content);
  }

  return sections;
}

function getSection(sections: Map<string, string>, keys: string[]): string {
  for (const key of keys) {
    const normalized = normalizeHeading(key);
    const body = sections.get(normalized);
    if (body) {
      return body;
    }
  }
  return "";
}

function parseTopLevelItem(text: string): MutableNowItem {
  const cleaned = stripMarkdownInline(text);
  let working = cleaned;
  let status: string | undefined;

  const statusMatch = working.match(/\(([^)]+)\)\s*$/);
  if (statusMatch?.[1]) {
    status = statusMatch[1].trim();
    working = working.slice(0, statusMatch.index).trim();
  }

  let title = working;
  let context: string | undefined;

  const splitToken = working.includes(" — ") ? " — " : working.includes(" - ") ? " - " : null;
  if (splitToken) {
    const [titlePart, ...rest] = working.split(splitToken);
    title = titlePart?.trim() || "";
    context = rest.join(splitToken).trim() || undefined;
  }

  if (/^title\s*:/i.test(title)) {
    title = title.replace(/^title\s*:/i, "").trim();
  }

  return {
    title: title || "Untitled",
    context,
    status
  };
}

function normalizeLink(value: string): string | undefined {
  const trimmed = value.trim();
  const markdownLink = trimmed.match(/\[[^\]]+\]\(([^)]+)\)/);
  const candidate = (markdownLink?.[1] || trimmed).trim();
  if (/^https?:\/\//i.test(candidate) || candidate.startsWith("/")) {
    return candidate;
  }
  return undefined;
}

function splitLabels(value: string): string[] {
  return stripMarkdownInline(value)
    .split(/[,/|]+/g)
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean);
}

function normalizeProgress(value: string): number | undefined {
  const cleaned = value.replace("%", "").trim();
  const parsed = Number.parseFloat(cleaned);
  if (Number.isNaN(parsed)) return undefined;
  return Math.max(0, Math.min(100, Math.round(parsed)));
}

function assignField(item: MutableNowItem, key: string, rawValue: string): void {
  const value = stripMarkdownInline(rawValue);
  if (!value) return;

  const normalizedKey = key.toLowerCase();
  if (normalizedKey === "title") {
    item.title = value;
    return;
  }

  if (normalizedKey === "context" || normalizedKey === "author" || normalizedKey === "artist") {
    item.context = item.context ? `${item.context}; ${value}` : value;
    return;
  }

  if (normalizedKey === "status") {
    item.status = value;
    return;
  }

  if (normalizedKey === "note" || normalizedKey === "why") {
    const note = normalizeNote(rawValue);
    item.note = item.note ? `${item.note} ${note}` : note;
    return;
  }

  if (normalizedKey === "link") {
    const link = normalizeLink(rawValue);
    if (link) {
      item.link = link;
    }
    return;
  }

  if (normalizedKey === "image" || normalizedKey === "cover" || normalizedKey === "artwork") {
    const imageCandidate = normalizeLink(rawValue) || rawValue.trim();
    if (imageCandidate) {
      item.image = imageCandidate;
    }
    return;
  }

  if (normalizedKey === "progress") {
    const progress = normalizeProgress(value);
    if (typeof progress === "number") {
      item.progress = progress;
    }
  }
}

function toNowItem(item: MutableNowItem, index: number): NowItem | null {
  const title = item.title.trim();
  if (!title) return null;

  return {
    id: `${toSlug(title)}-${index + 1}`,
    title,
    context: item.context?.trim() || undefined,
    status: item.status?.trim() || undefined,
    note: item.note?.trim() || undefined,
    link: item.link?.trim() || undefined,
    image: item.image?.trim() || undefined,
    progress: typeof item.progress === "number" ? item.progress : undefined
  };
}

function toArchiveItem(item: MutableArchiveItem, index: number): ArchiveItem | null {
  const title = item.title.trim();
  if (!title) return null;

  return {
    id: `${toSlug(title)}-${index + 1}`,
    title,
    labels: Array.from(new Set(item.labels.map((label) => label.trim().toLowerCase()).filter(Boolean))),
    context: item.context?.trim() || undefined,
    note: item.note?.trim() || undefined,
    when: item.when?.trim() || undefined,
    link: item.link?.trim() || undefined
  };
}

function parseStructuredItems(sectionBody: string): NowItem[] {
  const lines = sectionBody.split(/\r?\n/);
  const items: NowItem[] = [];
  let current: MutableNowItem | null = null;

  const flush = () => {
    if (!current) return;
    const ready = toNowItem(current, items.length);
    if (ready) {
      items.push(ready);
    }
    current = null;
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("<!--")) {
      continue;
    }

    const bulletMatch = rawLine.match(/^(\s*)-\s+(.*)$/);
    if (!bulletMatch) {
      if (current) {
        const continuation = stripMarkdownInline(trimmed);
        if (continuation) {
          current.note = current.note ? `${current.note} ${continuation}` : continuation;
        }
      }
      continue;
    }

    const indent = bulletMatch[1]?.length ?? 0;
    const payload = (bulletMatch[2] || "").trim();
    if (!payload) continue;

    const fieldMatch = payload.match(/^(title|context|author|artist|status|note|why|link|image|cover|artwork|progress)\s*:\s*(.+)$/i);

    if (indent > 0 && current) {
      if (fieldMatch) {
        assignField(current, fieldMatch[1], fieldMatch[2]);
      } else {
        const extraNote = stripMarkdownInline(payload);
        if (extraNote) {
          current.note = current.note ? `${current.note} ${extraNote}` : extraNote;
        }
      }
      continue;
    }

    if (fieldMatch && current) {
      assignField(current, fieldMatch[1], fieldMatch[2]);
      continue;
    }

    flush();
    current = parseTopLevelItem(payload);
  }

  flush();
  return items;
}

function parseArchiveItems(sectionBody: string): ArchiveItem[] {
  const lines = sectionBody.split(/\r?\n/);
  const items: ArchiveItem[] = [];
  let current: MutableArchiveItem | null = null;

  const flush = () => {
    if (!current) return;
    const ready = toArchiveItem(current, items.length);
    if (ready) items.push(ready);
    current = null;
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("<!--")) continue;

    const bulletMatch = rawLine.match(/^(\s*)-\s+(.*)$/);
    if (!bulletMatch) {
      if (current) {
        const continuation = stripMarkdownInline(trimmed);
        if (continuation) {
          current.note = current.note ? `${current.note} ${continuation}` : continuation;
        }
      }
      continue;
    }

    const indent = bulletMatch[1]?.length ?? 0;
    const payload = (bulletMatch[2] || "").trim();
    if (!payload) continue;

    const fieldMatch = payload.match(/^(title|label|labels|context|type|category|note|why|when|date|link)\s*:\s*(.+)$/i);

    if (indent > 0 && current) {
      if (!fieldMatch) {
        const extraNote = stripMarkdownInline(payload);
        if (extraNote) {
          current.note = current.note ? `${current.note} ${extraNote}` : extraNote;
        }
        continue;
      }

      const key = fieldMatch[1].toLowerCase();
      const rawValue = fieldMatch[2];

      if (key === "title") {
        current.title = stripMarkdownInline(rawValue) || current.title;
      } else if (key === "label" || key === "labels") {
        current.labels = Array.from(new Set([...current.labels, ...splitLabels(rawValue)]));
      } else if (key === "context" || key === "type" || key === "category") {
        const value = stripMarkdownInline(rawValue);
        if (value) current.context = current.context ? `${current.context}; ${value}` : value;
      } else if (key === "note" || key === "why") {
        const value = stripMarkdownInline(rawValue);
        if (value) current.note = current.note ? `${current.note} ${value}` : value;
      } else if (key === "when" || key === "date") {
        const value = stripMarkdownInline(rawValue);
        if (value) current.when = value;
      } else if (key === "link") {
        const link = normalizeLink(rawValue);
        if (link) current.link = link;
      }
      continue;
    }

    if (fieldMatch && current) {
      const key = fieldMatch[1].toLowerCase();
      const rawValue = fieldMatch[2];
      if (key === "label" || key === "labels") {
        current.labels = Array.from(new Set([...current.labels, ...splitLabels(rawValue)]));
      } else if (key === "when" || key === "date") {
        const value = stripMarkdownInline(rawValue);
        if (value) current.when = value;
      }
      continue;
    }

    flush();
    const parsed = parseTopLevelItem(payload);
    current = {
      title: parsed.title,
      context: parsed.context,
      labels: parsed.status ? splitLabels(parsed.status) : []
    };
  }

  flush();
  return items;
}

function parseSimpleBulletList(sectionBody: string): string[] {
  const lines = sectionBody.split(/\r?\n/);
  const bulletItems = lines
    .map((line) => line.match(/^\s*-\s+(.*)$/)?.[1] || "")
    .map((item) => stripMarkdownInline(item))
    .filter(Boolean);

  if (bulletItems.length > 0) {
    return bulletItems;
  }

  return sectionBody
    .split(/\r?\n/)
    .map((line) => stripMarkdownInline(line))
    .filter(Boolean);
}

export async function getNowPageData(): Promise<NowPageData> {
  const filePath = await resolveNowPath();
  const raw = await fs.readFile(filePath, "utf-8");
  const parsed = matter(raw);
  const sections = splitSections(parsed.content);

  const reading = parseStructuredItems(getSection(sections, ["reading"]));
  const listening = parseStructuredItems(getSection(sections, ["listening"]));
  const workingOn = parseStructuredItems(getSection(sections, ["workingon", "working"]));
  const recently = parseSimpleBulletList(getSection(sections, ["recently"]));
  const openTo = parseSimpleBulletList(getSection(sections, ["opento", "open"]));
  const archive = parseArchiveItems(getSection(sections, ["archive", "archives"]));

  return {
    title: typeof parsed.data.title === "string" ? parsed.data.title : "Now",
    updated: normalizeDate(parsed.data.updated ?? parsed.data.last_updated ?? parsed.data.date),
    location: typeof parsed.data.location === "string" ? parsed.data.location : undefined,
    shortSummary: typeof parsed.data.short_summary === "string" ? parsed.data.short_summary : undefined,
    reading,
    listening,
    workingOn,
    recently,
    openTo,
    archive
  };
}

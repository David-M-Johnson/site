import fs from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";
import { siteConfig } from "../site.config";

export type PublicDoc = {
  sourcePath: string;
  slug: string;
  title: string;
  excerpt: string;
  sectionLabel: string;
  publishedAt: string | null;
  headings: string[];
  content: string;
  treatFirstH2AsSubtitle: boolean;
};

export type WritingDoc = PublicDoc & {
  writingSlug: string;
};

type LoadedDoc = PublicDoc & {
  isPubliclyAccessible: boolean;
};

const REPO_ROOT = path.resolve(process.cwd(), "..", "..");
const CORPUS_ROOT = process.env.DAVID_CITE_CORPUS_DIR
  ? path.resolve(process.env.DAVID_CITE_CORPUS_DIR)
  : path.resolve(REPO_ROOT, siteConfig.corpusDir);

function toPosix(filePath: string): string {
  return filePath.replace(/\\/g, "/");
}

function pathToSlug(sourcePath: string): string {
  return sourcePath.replace(/\.md$/i, "").replace(/\//g, "--");
}

function writingSlug(sourcePath: string): string {
  return sourcePath
    .replace(/^writing\//, "")
    .replace(/\.md$/i, "")
    .replace(/\//g, "--");
}

function baseNameTitle(sourcePath: string): string {
  const name = path.basename(sourcePath, ".md");
  return name
    .split(/[_-]+/)
    .filter(Boolean)
    .map((part) => part[0]?.toUpperCase() + part.slice(1))
    .join(" ");
}

function extractHeadings(content: string): string[] {
  const headings: string[] = [];
  for (const line of content.split(/\r?\n/)) {
    const match = line.match(/^#{1,6}\s+(.+)$/);
    if (match) {
      headings.push(match[1].trim());
    }
  }
  return headings;
}

function extractTitle(sourcePath: string, content: string): string {
  const h1 = content.match(/^#\s+(.+)$/m);
  if (h1?.[1]) {
    return h1[1].trim();
  }
  return baseNameTitle(sourcePath);
}

function extractExcerpt(content: string): string {
  const lines = content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => !line.startsWith("#"));
  const first = lines[0] || "";
  if (first.length <= 180) {
    return first;
  }
  return `${first.slice(0, 177)}...`;
}

function titleCase(value: string): string {
  return value
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0]?.toUpperCase() + part.slice(1))
    .join(" ");
}

function deriveSectionLabel(sourcePath: string, frontmatter: Record<string, unknown>): string {
  const tags = frontmatter.tags;
  if (Array.isArray(tags) && typeof tags[0] === "string" && tags[0].trim()) {
    return titleCase(tags[0]);
  }

  if (typeof tags === "string" && tags.trim()) {
    return titleCase(tags.split(",")[0] || tags);
  }

  if (sourcePath.startsWith("writing/")) {
    const relative = sourcePath.replace(/^writing\//, "");
    const folder = relative.includes("/") ? relative.split("/", 1)[0] : "Feature";
    return titleCase(folder);
  }

  return titleCase(sourcePath.split("/", 1)[0] || "Notes");
}

function normalizePublishedAt(value: unknown): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString();
  }
  if (typeof value === "string" && value.trim()) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString();
    }
  }
  return null;
}

function globToRegex(glob: string): RegExp {
  const escaped = glob
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*\*/g, "::DOUBLE_STAR::")
    .replace(/\*/g, "[^/]*")
    .replace(/::DOUBLE_STAR::/g, ".*");
  return new RegExp(`^${escaped}$`);
}

function allowedPublicPath(sourcePath: string): boolean {
  if (!siteConfig.includeBiography && sourcePath.startsWith("biography/")) {
    return false;
  }

  const privateMatch = siteConfig.privateGlobs.some((pattern) => globToRegex(pattern).test(sourcePath));
  if (privateMatch) {
    return false;
  }

  return siteConfig.publicGlobs.some((pattern) => globToRegex(pattern).test(sourcePath));
}

async function discoverMarkdownFiles(rootDir: string): Promise<string[]> {
  try {
    await fs.access(rootDir);
  } catch (_error) {
    throw new Error(
      `Corpus directory not found at ${rootDir}. Set DAVID_CITE_CORPUS_DIR or update apps/web/site.config.ts`
    );
  }

  const found: string[] = [];

  async function walk(current: string): Promise<void> {
    const entries = await fs.readdir(current, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        await walk(fullPath);
      } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) {
        found.push(fullPath);
      }
    }
  }

  await walk(rootDir);
  return found;
}

function isPubliclyAccessible(frontmatter: Record<string, unknown>): boolean {
  if (frontmatter.public === false) {
    return false;
  }

  if (frontmatter.document_type === "college_application_essays") {
    return false;
  }

  return true;
}

async function loadOne(filePath: string): Promise<LoadedDoc> {
  const raw = await fs.readFile(filePath, "utf-8");
  const parsed = matter(raw);
  const relative = toPosix(path.relative(CORPUS_ROOT, filePath));
  const content = parsed.content.trim();
  const title = typeof parsed.data.title === "string" ? parsed.data.title : extractTitle(relative, content);
  const sectionLabel = deriveSectionLabel(relative, parsed.data);
  const publishedAt = normalizePublishedAt(parsed.data.date);

  return {
    sourcePath: relative,
    slug: pathToSlug(relative),
    title,
    excerpt: extractExcerpt(content),
    sectionLabel,
    publishedAt,
    headings: extractHeadings(content),
    content,
    treatFirstH2AsSubtitle: parsed.data.treatFirstH2AsSubtitle !== false,
    isPubliclyAccessible: isPubliclyAccessible(parsed.data)
  };
}

export async function getPublicDocs(): Promise<PublicDoc[]> {
  const files = await discoverMarkdownFiles(CORPUS_ROOT);
  const allowed = files
    .map((item) => toPosix(path.relative(CORPUS_ROOT, item)))
    .filter((relative) => allowedPublicPath(relative));

  const docs = await Promise.all(allowed.map((relative) => loadOne(path.join(CORPUS_ROOT, relative))));
  const publicDocs = docs
    .filter((doc) => doc.isPubliclyAccessible)
    .map(({ isPubliclyAccessible: _ignored, ...doc }) => doc);
  publicDocs.sort((a, b) => a.sourcePath.localeCompare(b.sourcePath));
  return publicDocs;
}

export async function getDocBySourcePath(sourcePath: string): Promise<PublicDoc | null> {
  const docs = await getPublicDocs();
  return docs.find((doc) => doc.sourcePath === sourcePath) ?? null;
}

export async function getWritingDocs(): Promise<WritingDoc[]> {
  const docs = await getPublicDocs();
  return docs
    .filter((doc) => doc.sourcePath.startsWith("writing/"))
    .map((doc) => ({
      ...doc,
      writingSlug: writingSlug(doc.sourcePath)
    }))
    .sort((a, b) => {
      if (a.publishedAt && b.publishedAt) {
        return b.publishedAt.localeCompare(a.publishedAt);
      }
      if (a.publishedAt) return -1;
      if (b.publishedAt) return 1;
      return a.title.localeCompare(b.title);
    });
}

export async function getWritingDocBySlug(slug: string): Promise<WritingDoc | null> {
  const docs = await getWritingDocs();
  return docs.find((doc) => doc.writingSlug === slug) ?? null;
}

export function getCorpusRoot(): string {
  return CORPUS_ROOT;
}

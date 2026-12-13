import fs from "node:fs/promises";
import path from "node:path";
import { writingSections } from "../content/writing-index";

const IMAGE_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp", ".avif"];
const PUBLIC_WRITING_IMAGE_DIR = path.join(process.cwd(), "public", "images", "writing");

export type WritingImage = {
  src: string;
  alt: string;
};

const writingItems = [...writingSections.science, ...writingSections.narrative, ...writingSections.essays];

function hasSourcePath(
  entry: (typeof writingItems)[number]
): entry is (typeof writingItems)[number] & { sourcePath: string } {
  return typeof entry === "object" && entry !== null && "sourcePath" in entry && typeof entry.sourcePath === "string";
}

async function resolveImageSrc(imageKey: string): Promise<string | null> {
  for (const extension of IMAGE_EXTENSIONS) {
    const filePath = path.join(PUBLIC_WRITING_IMAGE_DIR, `${imageKey}${extension}`);
    try {
      await fs.access(filePath);
      return `/images/writing/${imageKey}${extension}`;
    } catch {
      continue;
    }
  }

  return null;
}

export async function getWritingImageForKey(imageKey: string, alt: string): Promise<WritingImage | null> {
  const src = await resolveImageSrc(imageKey);
  if (!src) {
    return null;
  }

  return {
    src,
    alt
  };
}

export async function getWritingImageForSourcePath(sourcePath: string): Promise<WritingImage | null> {
  const item = writingItems.find((entry) => hasSourcePath(entry) && entry.sourcePath === sourcePath);
  if (!item) {
    return null;
  }

  return getWritingImageForKey(item.imageKey, item.imageAlt ?? item.title);
}

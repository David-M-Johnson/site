import fs from "node:fs/promises";
import path from "node:path";

const IMAGE_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp", ".avif"];
const PUBLIC_PROJECT_IMAGE_DIR = path.join(process.cwd(), "public", "images", "projects");

export type ProjectImage = {
  src: string;
};

async function resolveImageSrc(slug: string): Promise<string | null> {
  for (const extension of IMAGE_EXTENSIONS) {
    const filePath = path.join(PUBLIC_PROJECT_IMAGE_DIR, `${slug}${extension}`);
    try {
      await fs.access(filePath);
      return `/images/projects/${slug}${extension}`;
    } catch {
      continue;
    }
  }

  return null;
}

export async function getProjectImageForSlug(slug: string): Promise<ProjectImage | null> {
  const src = await resolveImageSrc(slug);
  if (!src) {
    return null;
  }

  return { src };
}

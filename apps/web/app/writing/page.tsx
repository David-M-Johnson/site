import { writingSections, type WritingShowcaseItem } from "../../content/writing-index";
import { WritingFrontPage, type ResolvedWritingItem, type WritingSectionKey } from "../../components/writing/writing-front-page";
import { getWritingDocs, type WritingDoc } from "../../lib/content";
import { getWritingImageForKey, getWritingImageForSourcePath } from "../../lib/writing-images";

export const metadata = {
  title: "Writing | David McQueston Johnson"
};

async function resolveItem(
  sectionKey: WritingSectionKey,
  item: WritingShowcaseItem,
  docsBySourcePath: Map<string, WritingDoc>
): Promise<ResolvedWritingItem> {
  const image = item.sourcePath
    ? await getWritingImageForSourcePath(item.sourcePath)
    : await getWritingImageForKey(item.imageKey, item.imageAlt ?? item.title);
  const imageSrc = image?.src ?? null;

  if (item.sourcePath) {
    const doc = docsBySourcePath.get(item.sourcePath);
    if (doc) {
      return {
        ...item,
        sectionKey,
        href: `/writing/${doc.writingSlug}`,
        imageSrc,
        excerpt: item.description ?? doc.excerpt,
        publishedAt: doc.publishedAt
      };
    }
  }

  if (item.externalHref) {
    return {
      ...item,
      sectionKey,
      href: item.externalHref,
      isExternal: true,
      imageSrc,
      excerpt: item.description ?? "",
      publishedAt: null
    };
  }

  if (item.internalHref) {
    return {
      ...item,
      sectionKey,
      href: item.internalHref,
      imageSrc,
      excerpt: item.description ?? "",
      publishedAt: null
    };
  }

  return {
    ...item,
    sectionKey,
    imageSrc,
    excerpt: item.description ?? "",
    publishedAt: null
  };
}

export default async function WritingIndexPage() {
  const posts = await getWritingDocs();
  const docsBySourcePath = new Map(posts.map((post) => [post.sourcePath, post]));
  const substackUrl = process.env.NEXT_PUBLIC_SUBSTACK_URL?.trim() ?? "";

  const [scienceItems, narrativeItems, essayItems] = await Promise.all([
    Promise.all(writingSections.science.map((item) => resolveItem("science", item, docsBySourcePath))),
    Promise.all(writingSections.narrative.map((item) => resolveItem("narrative", item, docsBySourcePath))),
    Promise.all(writingSections.essays.map((item) => resolveItem("essays", item, docsBySourcePath)))
  ]);

  return (
    <WritingFrontPage
      essaysItems={essayItems}
      scienceItems={scienceItems}
      narrativeItems={narrativeItems}
      substackUrl={substackUrl}
    />
  );
}

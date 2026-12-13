import { notFound } from "next/navigation";
import { ArticleLayout } from "../../../components/writing/article-layout";
import { getWritingDocBySlug, getWritingDocs } from "../../../lib/content";
import { getWritingImageForSourcePath } from "../../../lib/writing-images";

type WritingPageProps = {
  params: {
    slug: string;
  };
};

export async function generateStaticParams() {
  const docs = await getWritingDocs();
  return docs.map((doc) => ({ slug: doc.writingSlug }));
}

export default async function WritingPage({ params }: WritingPageProps) {
  const [post, allPosts] = await Promise.all([
    getWritingDocBySlug(params.slug),
    getWritingDocs()
  ]);
  if (!post) {
    notFound();
  }

  const moreWriting = allPosts.filter((item) => item.writingSlug !== post.writingSlug);
  const heroImage = await getWritingImageForSourcePath(post.sourcePath);
  return <ArticleLayout post={post} moreWriting={moreWriting} heroImage={heroImage} />;
}

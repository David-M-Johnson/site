import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { getSciencePaperBySlug, sciencePapers } from "../../../content/science-papers";

type SciencePaperPageProps = {
  params: {
    slug: string;
  };
};

export async function generateStaticParams() {
  return sciencePapers.map((paper) => ({ slug: paper.slug }));
}

export async function generateMetadata({ params }: SciencePaperPageProps): Promise<Metadata> {
  const paper = getSciencePaperBySlug(params.slug);
  if (!paper) {
    return {
      title: "Science Paper - David McQueston Johnson"
    };
  }

  return {
    title: `${paper.title} - David McQueston Johnson`,
    description: paper.description
  };
}

export default function SciencePaperPage({ params }: SciencePaperPageProps) {
  const paper = getSciencePaperBySlug(params.slug);
  if (!paper) {
    notFound();
  }

  permanentRedirect(paper.pdfSrc);
}

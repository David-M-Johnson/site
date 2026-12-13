import type { Metadata } from "next";
import { PageIntro } from "../../components/page-intro";
import { ProjectsGallery } from "../../components/projects/projects-gallery";
import { projects } from "../../content/projects";
import { getProjectImageForSlug } from "../../lib/project-images";

export const metadata: Metadata = {
  title: "Projects - David McQueston Johnson"
};

const PROJECT_PAGE_SKILLS = [
  "Python",
  "PyTorch",
  "scikit-learn",
  "NumPy / SciPy",
  "Machine Learning",
  "Data Structures & Algorithms",
  "Optimization",
  "Numerical Methods",
  "Statistical Modeling",
  "Monte Carlo",
  "Uncertainty Quantification",
  "HPC",
];

export default async function ProjectsPage() {
  const items = await Promise.all(
    projects.map(async (project) => {
      const image = await getProjectImageForSlug(project.slug);
      return {
        ...project,
        imageSrc: image?.src ?? project.imageSrc
      };
    })
  );

  return (
    <section className="page-shell mx-auto w-full max-w-[90rem] px-4 py-5 md:px-8 md:py-8">
      <PageIntro title="Projects" align="center" className="mb-8 md:mb-10">
        <div className="mt-5">
          <ul className="mx-auto hidden max-w-3xl flex-wrap justify-center gap-1.5 sm:flex md:gap-2">
            {PROJECT_PAGE_SKILLS.map((skill) => (
              <li
                key={skill}
                className="project-overview-skill-chip project-skill-chip rounded-full border px-3 py-1.5 font-semibold uppercase"
              >
                {skill}
              </li>
            ))}
          </ul>
        </div>
      </PageIntro>

      <ProjectsGallery items={items} />
    </section>
  );
}

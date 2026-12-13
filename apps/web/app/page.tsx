import { ChatClient } from "../components/chat/chat-client";
import { HomeProfileHeader } from "../components/home-profile-header";
import { NowStatusBoard } from "../components/now/now-status-board";
import { PageIntro } from "../components/page-intro";
import { ProjectsGallery } from "../components/projects/projects-gallery";
import { ResumeTerminalInline } from "../components/resume/resume-terminal-inline";
import { RESUME_PDF_HREF } from "../components/resume/resume-terminal-data";
import { projects } from "../content/projects";
import { getNowPageData } from "../lib/now-content";
import { getProjectImageForSlug } from "../lib/project-images";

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

function ChatSection() {
  return (
    <section>
      <ChatClient mode="embedded" />
    </section>
  );
}

export default async function HomePage() {
  const [projectItems, nowData] = await Promise.all([
    Promise.all(
      projects.map(async (project) => {
        const image = await getProjectImageForSlug(project.slug);
        return { ...project, imageSrc: image?.src ?? project.imageSrc };
      })
    ),
    getNowPageData()
  ]);

  return (
    <div className="home-scroll-page w-full">
      <HomeProfileHeader />

      <div className="home-section-stack min-w-0">
        <section id="chat" className="scroll-mt-8">
          <ChatSection />
        </section>

        <section id="projects" className="scroll-mt-8 md:scroll-mt-10">
          <section className="page-shell mx-auto w-full px-3 sm:px-5 md:px-8">
            <PageIntro title="Projects" align="center" className="home-section-intro">
              <div>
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
            <ProjectsGallery items={projectItems} />
          </section>
        </section>

        <section id="resume" className="scroll-mt-8 md:scroll-mt-10">
          <section className="mx-auto flex w-full flex-col overflow-hidden px-1 sm:px-2 md:px-4">
            <PageIntro title="Resume" align="center" className="home-section-intro resume-page-title shrink-0" />
            <div className="flex shrink-0 justify-center pb-3 md:pb-4">
              <a
                href={RESUME_PDF_HREF}
                download
                className="inline-flex min-h-12 w-full max-w-md items-center justify-center rounded-full border-2 border-accent bg-surface px-6 py-3 text-center text-base font-semibold uppercase tracking-[0.2em] text-accent shadow-soft transition hover:-translate-y-0.5 hover:bg-accent hover:text-[color:var(--surface)]"
              >
                Download PDF
              </a>
            </div>
            <div className="h-[48dvh] min-h-[360px] max-h-[560px] md:h-[52dvh] md:min-h-[400px]">
              <ResumeTerminalInline autoFocus={false} />
            </div>
          </section>
        </section>

        <section id="now" className="scroll-mt-8 md:scroll-mt-10">
          <NowStatusBoard data={nowData} />
        </section>
      </div>
    </div>
  );
}

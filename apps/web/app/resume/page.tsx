import type { Metadata } from "next";
import { ResumeTerminalInline } from "../../components/resume/resume-terminal-inline";
import { RESUME_PDF_HREF } from "../../components/resume/resume-terminal-data";

export const metadata: Metadata = {
  title: "Resume - David McQueston Johnson"
};

export default function ResumePage() {
  return (
    <section className="mx-auto flex h-[calc(100dvh-5rem)] w-full max-w-[84rem] flex-col overflow-hidden px-2 pb-2 pt-12 sm:py-2 md:h-[calc(100dvh-5.75rem)] md:px-4 md:py-4">
      <div className="flex shrink-0 justify-center pb-3 pt-1 md:pb-4">
        <a
          href={RESUME_PDF_HREF}
          download
          className="inline-flex min-h-12 w-full max-w-sm items-center justify-center rounded-full border-2 border-accent bg-surface px-6 py-3 text-center text-sm font-semibold uppercase tracking-[0.28em] text-accent shadow-soft transition hover:-translate-y-0.5 hover:bg-accent hover:text-[color:var(--surface)]"
        >
          Download PDF
        </a>
      </div>
      <div className="min-h-0 flex-1">
        <ResumeTerminalInline />
      </div>
    </section>
  );
}

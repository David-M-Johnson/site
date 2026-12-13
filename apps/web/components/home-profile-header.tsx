import Image from "next/image";
import { DAVID_EMAIL, DAVID_EMAIL_MAILTO, DAVID_LINKEDIN_URL } from "../lib/contact";

export function HomeProfileHeader() {
  return (
    <header className="mx-auto w-full pt-12 sm:pt-8 md:pt-4">
      <div className="grid items-center gap-6 rounded-[2rem] border border-border/75 bg-[color:color-mix(in_srgb,var(--surface)_82%,transparent)] px-5 py-6 shadow-soft backdrop-blur-sm sm:grid-cols-[10rem_minmax(0,1fr)] sm:px-7 sm:py-7 md:gap-8 md:px-9 xl:grid-cols-[11.5rem_minmax(0,1fr)_11.5rem] xl:px-10">
        <div className="mx-auto h-36 w-36 overflow-hidden rounded-full border-2 border-accent bg-surface-2 sm:h-40 sm:w-40 xl:h-44 xl:w-44">
          <Image
            src="/images/headshot_2026.jpg"
            alt="Headshot of David McQueston Johnson"
            width={720}
            height={900}
            className="h-full w-full object-cover"
            priority
          />
        </div>

        <div className="min-w-0 text-center">
          <h1 className="profile-name whitespace-nowrap text-[clamp(1.15rem,2.8vw,3.6rem)] font-semibold leading-[0.92] tracking-[-0.05em] text-text">
            David McQueston Johnson
          </h1>
          <div className="mt-4 space-y-1 text-base leading-7 text-muted md:text-xl md:leading-8">
            <p>
              <strong className="font-bold text-text">MEng Operations Research</strong>, Cornell Tech
            </p>
            <p>
              <strong className="font-bold text-text">BS Engineering Physics</strong>, Cornell University
            </p>
          </div>
          <p className="mt-4 text-base leading-7 text-muted md:text-xl md:leading-8">
            Physics <span aria-hidden="true" className="px-1 text-accent-ink">·</span> Applied ML{" "}
            <span aria-hidden="true" className="px-1 text-accent-ink">·</span> Optimization
          </p>
        </div>

        <nav
          aria-label="Profile links"
          className="flex flex-col items-center justify-center gap-y-2.5 border-t border-border/70 pt-4 text-center text-base font-semibold sm:col-span-2 sm:gap-y-3 sm:pt-5 md:text-xl xl:col-span-1 xl:gap-y-4 xl:border-t-0 xl:pt-0"
        >
          <a
            href={DAVID_EMAIL_MAILTO}
            className="text-accent-ink underline decoration-accent/60 underline-offset-[0.3em] transition hover:text-text focus-visible:ring-2 focus-visible:ring-accent/70"
          >
            {DAVID_EMAIL}
          </a>
          <a
            href={DAVID_LINKEDIN_URL}
            target="_blank"
            rel="noreferrer"
            className="text-accent-ink underline decoration-accent/60 underline-offset-[0.3em] transition hover:text-text focus-visible:ring-2 focus-visible:ring-accent/70"
          >
            LinkedIn <span aria-hidden="true">↗</span>
          </a>
          <a
            href="/media/david-mcqueston-cv.pdf"
            target="_blank"
            rel="noreferrer"
            className="text-accent-ink underline decoration-accent/60 underline-offset-[0.3em] transition hover:text-text focus-visible:ring-2 focus-visible:ring-accent/70"
          >
            C.V.
          </a>
        </nav>
      </div>
    </header>
  );
}

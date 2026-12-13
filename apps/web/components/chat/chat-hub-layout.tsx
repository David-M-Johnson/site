import Image from "next/image";
import Link from "next/link";
import { ChatClient } from "./chat-client";
import { PageIntro } from "../page-intro";

const quickLinks = [
  {
    title: "Projects",
    href: "/projects",
    excerpt: "Research, software, papers, and writing projects",
    cta: "Open"
  },
  {
    title: "Resume",
    href: "/resume",
    excerpt: "Learn about my experience",
    cta: "Open"
  },
  {
    title: "Now",
    href: "/now",
    excerpt: "What I'm focused on now",
    cta: "View"
  },
  {
    title: "Writing",
    href: "/writing",
    excerpt: "A few article selections",
    cta: "Browse"
  }
];

type ChatHubLayoutProps = {
  showSidebar?: boolean;
};

export function ChatHubLayout({ showSidebar = true }: ChatHubLayoutProps) {
  const chatMain = (
    <div className="space-y-6">
      <PageIntro
        title={
          <span
            className="inline-block text-[clamp(2.55rem,5vw,4.5rem)] font-semibold tracking-[-0.05em]"
            style={{ color: "color-mix(in srgb, var(--accent) 30%, var(--accent-ink) 70%)" }}
          >
            <span className="text-text">Talk with </span>
            D
            <span className="font-black text-text">A</span>
            V
            <span className="font-black text-text">I</span>
            D
          </span>
        }
        className="px-1 pb-6 pt-1 md:px-2"
      />

      <div>
        <ChatClient mode="embedded" />
      </div>
    </div>
  );

  if (!showSidebar) {
    return <section>{chatMain}</section>;
  }

  return (
    <section className="py-2">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.66fr)_minmax(20rem,0.94fr)] lg:gap-10">
        <div className="order-2 lg:order-1">{chatMain}</div>

        <aside className="order-1 space-y-6 lg:order-2">
          <section className="px-3 pt-2">
            <div className="mx-auto h-[10.5rem] w-[10.5rem] overflow-hidden rounded-full border-2 border-accent bg-surface-2 md:h-48 md:w-48">
              <Image
                src="/images/headshot_2026.jpg"
                alt="Headshot of David McQueston Johnson"
                width={720}
                height={900}
                className="h-full w-full object-cover"
                priority
              />
            </div>
            <h2 className="mt-4 whitespace-nowrap text-center text-[clamp(1.55rem,6vw,2rem)] font-semibold tracking-[-0.03em] text-text">
              David McQueston Johnson
            </h2>
            <p className="mt-2 text-center text-sm leading-7 text-muted">
              Physics, optimization, machine learning, education, and philosophy.
            </p>
          </section>

          <section className="px-2 pt-2">
            <p className="text-sm font-semibold uppercase tracking-[0.12em] text-muted">Around the site</p>
            <nav className="mt-4 space-y-1">
              {quickLinks.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="group block px-2 py-4 transition"
                >
                  <div className="flex items-center justify-between gap-4">
                    <h3 className="text-base font-semibold text-text transition-colors group-hover:text-accent-ink">
                      {item.title}
                    </h3>
                    <span className="field-note-text transition-colors group-hover:text-text">{item.cta}</span>
                  </div>
                  <p className="mt-1 text-sm leading-6 text-muted">{item.excerpt}</p>
                </Link>
              ))}
            </nav>
          </section>

          <section className="px-2 pt-6">
            <p className="text-sm font-semibold uppercase tracking-[0.12em] text-muted">How this works</p>
            <p className="mt-3 text-sm leading-7 text-muted">
              <span className="font-semibold tracking-[0.03em] text-text">
                D<span className="font-bold text-accent-ink">A</span>V<span className="font-bold text-accent-ink">I</span>D
              </span>{" "}
              answers from an indexed corpus of my markdown notes. Your question is matched against retrieved note
              chunks, those snippets are passed to the model with source labels like <span className="font-mono text-text">[S1]</span>,
              and the response is checked for valid inline citations before it is kept. If the retrieved evidence is
              too weak, it falls back instead of guessing.
            </p>
          </section>
        </aside>
      </div>
    </section>
  );
}

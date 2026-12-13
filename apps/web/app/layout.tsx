import type { Metadata } from "next";
import "./globals.css";
import { ColorModeToggle } from "../components/color-mode-toggle";
import { ParticleCanvas } from "../components/particle-canvas";
import { COLOR_MODE_BOOTSTRAP_SCRIPT } from "../lib/color-mode";

export const metadata: Metadata = {
  metadataBase: new URL("https://davidmcqueston.com"),
  title: {
    default: "David McQueston Johnson",
    template: "%s — David McQueston Johnson"
  },
  description:
    "David McQueston Johnson's personal site: physics, applied machine learning, optimization, projects, writing, resume, and a citation-first AI chat.",
  alternates: {
    canonical: "/"
  },
  openGraph: {
    type: "website",
    url: "https://davidmcqueston.com",
    siteName: "David McQueston Johnson",
    title: "David McQueston Johnson",
    description:
      "Physics, applied machine learning, optimization, projects, writing, resume, and a citation-first AI chat.",
    images: [
      {
        url: "/images/headshot_2026.jpg",
        width: 1600,
        height: 1280,
        alt: "David McQueston Johnson"
      }
    ]
  },
  twitter: {
    card: "summary_large_image",
    title: "David McQueston Johnson",
    description:
      "Physics, applied machine learning, optimization, projects, writing, resume, and a citation-first AI chat.",
    images: ["/images/headshot_2026.jpg"]
  },
  icons: {
    icon: "/daytime.png",
    shortcut: "/daytime.png",
    apple: "/daytime.png"
  }
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preload" href="/fonts/newsreader-600.ttf" as="font" type="font/ttf" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/source-sans-3-400.ttf" as="font" type="font/ttf" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/source-sans-3-700.ttf" as="font" type="font/ttf" crossOrigin="anonymous" />
      </head>
      <body suppressHydrationWarning>
        <script dangerouslySetInnerHTML={{ __html: COLOR_MODE_BOOTSTRAP_SCRIPT }} />
        <ParticleCanvas />
        <div className="floating-color-mode">
          <ColorModeToggle />
        </div>
        <div id="particleCanvasContentWrapper">
          <main className="mx-auto w-full max-w-[86rem] px-4 pb-12 pt-8 md:px-8 md:pb-16 md:pt-10">{children}</main>
          <img src="/images/clocktower.png" alt="" aria-hidden="true" className="clocktower-overlay" />
        </div>
      </body>
    </html>
  );
}

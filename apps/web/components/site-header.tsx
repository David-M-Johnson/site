"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ColorModeToggle } from "./color-mode-toggle";

const nav = [
  { href: "/", label: "Home" },
  { href: "/projects", label: "Projects" },
  { href: "/writing", label: "Writing" },
  { href: "/now", label: "Now" },
  { href: "/resume", label: "Resume" }
];

export function SiteHeader() {
  const pathname = usePathname();

  const isActive = (href: string) => {
    if (href === "/") {
      return pathname === "/";
    }

    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <header className="site-header sticky top-0 z-30 border-b border-border">
      <div className="mx-auto flex w-full max-w-[80rem] items-center justify-between gap-4 px-4 py-4 md:px-8">
        <Link href="/" className="site-brand transition hover:text-accent-ink">
          <span className="site-brand-name">David McQueston Johnson</span>
        </Link>
        <div className="flex min-w-0 items-center justify-end gap-3 md:gap-5">
          <nav className="site-nav overflow-x-auto">
            {nav.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive(item.href) ? "page" : undefined}
                className={`site-nav-link whitespace-nowrap ${
                  isActive(item.href) ? "site-nav-link-current" : ""
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <ColorModeToggle />
        </div>
      </div>
    </header>
  );
}

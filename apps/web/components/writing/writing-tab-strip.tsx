"use client";

import { MouseEvent, useEffect } from "react";

const TABS = [
  { key: "home", label: "Home" },
  { key: "essays", label: "Essays" },
  { key: "science", label: "Science" },
  { key: "narrative", label: "Narrative" }
] as const;

const WRITING_TAB_SHELL_ID = "writing-tab-shell";

type WritingTab = (typeof TABS)[number]["key"];

function isWritingTab(value: string): value is WritingTab {
  return TABS.some((tab) => tab.key === value);
}

function activeTabFromLocation(): WritingTab {
  if (typeof window === "undefined") {
    return "home";
  }

  const hash = window.location.hash.replace("#", "").toLowerCase();
  return isWritingTab(hash) ? hash : "home";
}

function setShellActiveTab(tab: WritingTab) {
  const shell = document.getElementById(WRITING_TAB_SHELL_ID);
  if (shell) {
    shell.dataset.activeTab = tab;
  }
}

export function WritingTabStrip() {
  useEffect(() => {
    const syncActiveTab = () => {
      setShellActiveTab(activeTabFromLocation());
    };

    syncActiveTab();
    window.addEventListener("hashchange", syncActiveTab);
    window.addEventListener("popstate", syncActiveTab);

    return () => {
      window.removeEventListener("hashchange", syncActiveTab);
      window.removeEventListener("popstate", syncActiveTab);
    };
  }, []);

  const onTabClick = (event: MouseEvent<HTMLAnchorElement>, tab: WritingTab) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }

    event.preventDefault();

    const currentTab = activeTabFromLocation();
    if (currentTab === tab) {
      return;
    }

    const nextUrl = new URL(window.location.href);
    if (tab === "home") {
      nextUrl.hash = "";
    } else {
      nextUrl.hash = tab;
    }

    setShellActiveTab(tab);
    window.history.pushState({ writingTab: tab }, "", nextUrl.toString());
  };

  return (
    <nav className="mt-2">
      <div className="flex justify-center px-1">
        <div className="writing-tab-list writing-divider-rule grid w-full max-w-sm grid-cols-2 items-center gap-1 rounded-[1.35rem] border bg-surface/80 p-1.5 sm:inline-flex sm:w-auto sm:max-w-full sm:overflow-x-auto sm:rounded-full">
          {TABS.map((tab) => (
            <a
              key={tab.key}
              href={tab.key === "home" ? "/writing" : `#${tab.key}`}
              onClick={(event) => onTabClick(event, tab.key)}
              className={`writing-tab-link writing-tab-link-${tab.key} inline-flex min-h-11 items-center justify-center whitespace-nowrap px-3 py-2 text-[0.76rem] font-semibold uppercase tracking-[0.15em] transition sm:px-4 md:px-5`}
            >
              {tab.label}
            </a>
          ))}
        </div>
      </div>
    </nav>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { DeskObject } from "../../content/aboutDesk";
import { DeskSceneV2 } from "./DeskSceneV2";

type AboutDeskV2Props = {
  objects: DeskObject[];
  defaultSelectedId?: string;
};

const palette = {
  cream: "#F4E2D9",
  sage: "#B4C5B4",
  slate: "#4E5759"
};

const selectionEventName = "about-desk-selection-change";

function emitSelection(id: string): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(selectionEventName, { detail: { id } }));
}

export function AboutDeskV2({ objects, defaultSelectedId }: AboutDeskV2Props) {
  const initialId = useMemo(() => {
    if (defaultSelectedId && objects.some((obj) => obj.id === defaultSelectedId)) {
      return defaultSelectedId;
    }
    return objects[0]?.id ?? "";
  }, [defaultSelectedId, objects]);

  const [selectedId, setSelectedId] = useState(initialId);
  const selectedObject = objects.find((obj) => obj.id === selectedId) ?? objects[0];

  const handleSelect = (id: string) => {
    setSelectedId(id);
    emitSelection(id);
  };

  useEffect(() => {
    const fromHash = decodeURIComponent(window.location.hash.replace(/^#/, ""));
    if (fromHash && objects.some((obj) => obj.id === fromHash)) {
      setSelectedId(fromHash);
      emitSelection(fromHash);
    }

    const onHashChange = () => {
      const next = decodeURIComponent(window.location.hash.replace(/^#/, ""));
      if (next && objects.some((obj) => obj.id === next)) {
        setSelectedId(next);
        emitSelection(next);
      }
    };

    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [objects]);

  useEffect(() => {
    if (!selectedId) return;
    const current = decodeURIComponent(window.location.hash.replace(/^#/, ""));
    if (current === selectedId) return;
    const nextUrl = `${window.location.pathname}${window.location.search}#${selectedId}`;
    window.history.replaceState(null, "", nextUrl);
  }, [selectedId]);

  return (
    <section className="mt-10">
      <header className="mb-4 md:mb-5">
        <h2 className="text-2xl font-semibold text-text md:text-3xl">Explore the desk</h2>
        <p className="mt-2 text-sm text-muted md:text-base">Click an object to learn more.</p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(320px,1fr)]">
        <div>
          <DeskSceneV2 objects={objects} selectedId={selectedId} onSelect={handleSelect} />

          <nav className="mt-5" aria-label="Desk object list">
            <ul className="flex flex-wrap gap-2">
              {objects.map((obj) => {
                const selected = obj.id === selectedId;
                return (
                  <li key={`chip-${obj.id}`}>
                    <button
                      type="button"
                      onClick={() => handleSelect(obj.id)}
                      className="rounded-full border px-3 py-1.5 text-xs font-semibold transition"
                      style={{
                        color: palette.slate,
                        borderColor: selected ? `${palette.slate}B0` : `${palette.slate}52`,
                        backgroundColor: selected ? `${palette.sage}B8` : `${palette.cream}D9`
                      }}
                    >
                      {obj.label}
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>

        <article
          id="about-desk-panel"
          role="region"
          aria-live="polite"
          aria-labelledby={selectedObject ? `desk-panel-title-${selectedObject.id}` : undefined}
          className="rounded-2xl border p-5 shadow-soft md:p-6"
          style={{ borderColor: `${palette.slate}33`, backgroundColor: `${palette.cream}E8` }}
        >
          {selectedObject ? (
            <>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">{selectedObject.label}</p>

              <h3 id={`desk-panel-title-${selectedObject.id}`} className="mt-2 text-2xl font-semibold text-text">
                {selectedObject.title}
              </h3>

              <div className="mt-4 space-y-3 text-sm leading-7 text-text md:text-base">
                {selectedObject.body.map((paragraph, index) => (
                  <p key={`${selectedObject.id}-body-${index}`}>{paragraph}</p>
                ))}
              </div>

              <div className="mt-5">
                <h4 className="text-sm font-semibold text-text">Anchors</h4>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-text/90">
                  {selectedObject.anchors.map((anchor) => (
                    <li key={`${selectedObject.id}-anchor-${anchor}`}>{anchor}</li>
                  ))}
                </ul>
              </div>

              {selectedObject.cta ? (
                <div className="mt-5">
                  <Link
                    href={selectedObject.cta.href}
                    className="inline-flex text-sm font-semibold underline decoration-[1.5px] underline-offset-4 transition"
                    style={{ color: `${palette.slate}CC` }}
                  >
                    {selectedObject.cta.label} →
                  </Link>
                </div>
              ) : null}
            </>
          ) : (
            <p className="text-sm text-muted">Select an object to begin.</p>
          )}
        </article>
      </div>
    </section>
  );
}

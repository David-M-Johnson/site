"use client";

import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import type { DeskObject } from "../../content/aboutDesk";

type AboutHeaderImageProps = {
  objects: DeskObject[];
};

const selectionEventName = "about-desk-selection-change";

function readHashId(): string | null {
  const id = decodeURIComponent(window.location.hash.replace(/^#/, ""));
  return id || null;
}

export function AboutHeaderImage({ objects }: AboutHeaderImageProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    const onHashChange = () => {
      setSelectedId(readHashId());
    };

    const onSelectionChange = (event: Event) => {
      const custom = event as CustomEvent<{ id?: string }>;
      const nextId = custom.detail?.id;
      setSelectedId(nextId && nextId.length > 0 ? nextId : null);
    };

    onHashChange();
    window.addEventListener("hashchange", onHashChange);
    window.addEventListener(selectionEventName, onSelectionChange as EventListener);

    return () => {
      window.removeEventListener("hashchange", onHashChange);
      window.removeEventListener(selectionEventName, onSelectionChange as EventListener);
    };
  }, []);

  const selectedObject = useMemo(() => {
    if (!selectedId) return undefined;
    return objects.find((obj) => obj.id === selectedId);
  }, [objects, selectedId]);

  return (
    <div className="flex items-center justify-center rounded-2xl border border-border/55 bg-surface p-6 shadow-soft">
      {selectedObject?.image ? (
        <figure className="w-full">
          <Image
            src={selectedObject.image.src}
            alt={selectedObject.image.alt}
            width={360}
            height={420}
            className="h-auto w-full rounded-xl border object-cover"
            style={{ borderColor: "#4E575955" }}
          />
          {selectedObject.image.caption ? (
            <figcaption className="mt-2 text-center text-xs text-muted">{selectedObject.image.caption}</figcaption>
          ) : null}
        </figure>
      ) : (
        <div
          className="flex aspect-[3/4] w-full max-w-[180px] items-center justify-center rounded-xl border text-5xl font-semibold tracking-[0.08em]"
          style={{ borderColor: "#4E575955", backgroundColor: "#DFDBD3", color: "#4E5759" }}
          aria-label="DJ placeholder image"
        >
          DJ
        </div>
      )}
    </div>
  );
}


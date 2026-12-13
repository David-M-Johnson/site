"use client";

import ReactMarkdown from "react-markdown";
import rehypeSanitize from "rehype-sanitize";
import remarkGfm from "remark-gfm";
import { useEffect, useState } from "react";
import { ProjectEntry, getProjectGroupTitle, projects } from "../../content/projects";

type ProjectGalleryProps = {
  items?: ProjectEntry[];
};

type RGB = {
  r: number;
  g: number;
  b: number;
};

type ProjectPalette = {
  from: string;
  to: string;
};

const PROJECT_MARKDOWN_CLASS =
  "prose prose-sm max-w-none text-text prose-p:my-0 prose-p:leading-7 prose-strong:text-text prose-em:text-text prose-a:text-accent-ink prose-a:underline prose-a:decoration-accent/60 prose-ul:my-3 prose-ul:pl-5 prose-li:my-1 prose-code:rounded prose-code:bg-surface/70 prose-code:px-1 prose-code:py-0.5 prose-code:text-text";

const PROJECT_ORDER = [
  "sheared-flow-stabilized-z-pinch",
  "frozen-out-condition-in-magnetic-reconnection",
  "gas-puff-release-mechanism",
  "brownian-motion-and-thermal-diffusion",
  "gamma-ray-spectroscopy",
  "muon-decay-lifetime-measurements",
  "solar-panel-frequency-response",
  "general-dynamics-engineering-management",
  "hpc-job-status-monitor",
  "redwood-charcuterie-board"
] as const;

function clampChannel(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function rgbToHex(rgb: RGB): string {
  return `#${[rgb.r, rgb.g, rgb.b]
    .map((channel) => clampChannel(channel).toString(16).padStart(2, "0"))
    .join("")}`;
}

function rgbToHsl(rgb: RGB): { h: number; s: number; l: number } {
  const r = rgb.r / 255;
  const g = rgb.g / 255;
  const b = rgb.b / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;

  if (max === min) {
    return { h: 0, s: 0, l };
  }

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;

  if (max === r) {
    h = (g - b) / d + (g < b ? 6 : 0);
  } else if (max === g) {
    h = (b - r) / d + 2;
  } else {
    h = (r - g) / d + 4;
  }

  return { h: h / 6, s, l };
}

function hslToRgb(hsl: { h: number; s: number; l: number }): RGB {
  const { h, s, l } = hsl;

  if (s === 0) {
    const value = clampChannel(l * 255);
    return { r: value, g: value, b: value };
  }

  const hueToRgb = (p: number, q: number, t: number) => {
    let adjusted = t;
    if (adjusted < 0) adjusted += 1;
    if (adjusted > 1) adjusted -= 1;
    if (adjusted < 1 / 6) return p + (q - p) * 6 * adjusted;
    if (adjusted < 1 / 2) return q;
    if (adjusted < 2 / 3) return p + (q - p) * (2 / 3 - adjusted) * 6;
    return p;
  };

  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;

  return {
    r: clampChannel(hueToRgb(p, q, h + 1 / 3) * 255),
    g: clampChannel(hueToRgb(p, q, h) * 255),
    b: clampChannel(hueToRgb(p, q, h - 1 / 3) * 255)
  };
}

function enhanceAccent(rgb: RGB): RGB {
  const { h, s, l } = rgbToHsl(rgb);
  return hslToRgb({
    h,
    s: Math.min(0.92, Math.max(0.52, s * 1.45)),
    l: Math.min(0.7, Math.max(0.42, l))
  });
}

async function extractProjectPalette(src: string): Promise<ProjectPalette | null> {
  return new Promise((resolve) => {
    const image = new window.Image();
    image.decoding = "async";

    image.onload = () => {
      const canvas = document.createElement("canvas");
      const size = 28;
      canvas.width = size;
      canvas.height = size;

      const context = canvas.getContext("2d");
      if (!context) {
        resolve(null);
        return;
      }

      context.drawImage(image, 0, 0, size, size);
      const { data } = context.getImageData(0, 0, size, size);

      let leftWeight = 0;
      let rightWeight = 0;
      let anyWeight = 0;

      const left: RGB = { r: 0, g: 0, b: 0 };
      const right: RGB = { r: 0, g: 0, b: 0 };
      const any: RGB = { r: 0, g: 0, b: 0 };

      for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
          const index = (y * size + x) * 4;
          const alpha = data[index + 3];
          if (alpha < 32) {
            continue;
          }

          const sample = {
            r: data[index],
            g: data[index + 1],
            b: data[index + 2]
          };
          const { s, l } = rgbToHsl(sample);
          if (l < 0.12 || l > 0.88) {
            continue;
          }

          const saturationWeight = Math.max(0, s - 0.1);
          const lightnessWeight = 1 - Math.abs(l - 0.54);
          const weight = saturationWeight * Math.max(0.12, lightnessWeight);
          if (weight <= 0.015) {
            continue;
          }

          any.r += sample.r * weight;
          any.g += sample.g * weight;
          any.b += sample.b * weight;
          anyWeight += weight;

          if (x < size / 2) {
            left.r += sample.r * weight;
            left.g += sample.g * weight;
            left.b += sample.b * weight;
            leftWeight += weight;
          } else {
            right.r += sample.r * weight;
            right.g += sample.g * weight;
            right.b += sample.b * weight;
            rightWeight += weight;
          }
        }
      }

      if (anyWeight === 0) {
        resolve(null);
        return;
      }

      const average = (sum: RGB, weight: number): RGB => ({
        r: sum.r / weight,
        g: sum.g / weight,
        b: sum.b / weight
      });

      const overall = enhanceAccent(average(any, anyWeight));
      const leftAverage = enhanceAccent(average(leftWeight > 0 ? left : any, leftWeight > 0 ? leftWeight : anyWeight));
      const rightAverage = enhanceAccent(average(rightWeight > 0 ? right : any, rightWeight > 0 ? rightWeight : anyWeight));

      resolve({
        from: rgbToHex(leftAverage),
        to: rgbToHex(rightAverage === leftAverage ? overall : rightAverage)
      });
    };

    image.onerror = () => resolve(null);
    image.src = src;
  });
}

function orderedProjects(items: ProjectEntry[]): ProjectEntry[] {
  const order = new Map<string, number>(PROJECT_ORDER.map((slug, index) => [slug, index]));
  return [...items].sort((left, right) => (order.get(left.slug) ?? 999) - (order.get(right.slug) ?? 999));
}

function tileTone(project: ProjectEntry): string {
  switch (project.slug) {
    case "sheared-flow-stabilized-z-pinch":
      return "bg-[#e4e8e4]";
    case "frozen-out-condition-in-magnetic-reconnection":
      return "bg-[#dde5ee]";
    case "gas-puff-release-mechanism":
      return "bg-[#e3ded8]";
    case "brownian-motion-and-thermal-diffusion":
      return "bg-[#dce8de]";
    case "gamma-ray-spectroscopy":
      return "bg-[#e3dcd8]";
    case "muon-decay-lifetime-measurements":
      return "bg-[#dfe5f0]";
    case "solar-panel-frequency-response":
      return "bg-[#e1e5d2]";
    case "general-dynamics-engineering-management":
      return "bg-[#e2dfd9]";
    case "hpc-job-status-monitor":
      return "bg-[#dbe4e8]";
    case "redwood-charcuterie-board":
      return "bg-[#dce5da]";
    default:
      return "bg-[#e6e7e2]";
  }
}

function PlasmaArt() {
  return (
    <>
      <div className="absolute left-1/2 top-1/2 h-44 w-44 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/35" />
      <div className="absolute left-1/2 top-1/2 h-28 w-28 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/24" />
      <div className="absolute left-10 top-9 h-px w-36 rotate-[18deg] bg-white/30" />
      <div className="absolute left-16 top-16 h-px w-44 rotate-[18deg] bg-white/18" />
      <div className="absolute bottom-10 right-10 h-24 w-24 rounded-full bg-white/10 blur-2xl" />
    </>
  );
}

function ExperimentArt() {
  return (
    <>
      <div className="absolute left-10 top-10 grid grid-cols-4 gap-4 opacity-80">
        {Array.from({ length: 12 }).map((_, index) => (
          <span key={`experiment-dot-${index}`} className="h-3 w-3 rounded-full border border-white/28 bg-white/10" />
        ))}
      </div>
      <div className="absolute bottom-12 right-12 h-28 w-28 rounded-full border border-white/22" />
      <div className="absolute bottom-[4.5rem] right-[4.5rem] h-16 w-16 rounded-full border border-white/14" />
    </>
  );
}

function EngineeringArt() {
  return (
    <>
      <div className="absolute left-12 top-14 h-px w-40 rotate-[16deg] bg-white/30" />
      <div className="absolute left-20 top-24 h-px w-56 rotate-[16deg] bg-white/18" />
      <div className="absolute right-16 top-14 h-24 w-24 rounded-[1.8rem] border border-white/22" />
      <div className="absolute bottom-12 left-12 h-24 w-24 rounded-full bg-white/10 blur-2xl" />
    </>
  );
}

function TileArt({
  project,
  palette,
  variant = "modal"
}: {
  project: ProjectEntry;
  palette?: ProjectPalette | null;
  variant?: "grid" | "modal";
}) {
  if (project.imageSrc) {
    const frameStyle = palette
      ? {
          background: `linear-gradient(145deg, ${palette.from} 0%, ${palette.to} 100%)`
        }
      : undefined;

    if (variant === "modal") {
      return (
        <div className="flex h-full items-stretch pl-6 pr-3 py-6 md:pl-8 md:pr-4 md:py-8">
          <div
            className={`flex h-full w-full items-center justify-center rounded-[2rem] px-5 py-5 shadow-[0_22px_54px_rgba(31,49,39,0.1)] md:px-6 md:py-6 ${palette ? "" : tileTone(project)}`}
            style={frameStyle}
          >
            <img
              src={project.imageSrc}
              alt=""
              className="block h-auto max-h-full w-auto max-w-full rounded-[1.35rem] object-contain"
            />
          </div>
        </div>
      );
    }

    return (
      <div className="flex h-full items-center justify-center">
        <div
          className={`w-full rounded-[2rem] p-5 shadow-[0_22px_54px_rgba(31,49,39,0.1)] md:p-6 ${palette ? "" : tileTone(project)}`}
          style={frameStyle}
        >
          <img
            src={project.imageSrc}
            alt=""
            className="block h-auto w-full rounded-[1.35rem] transition duration-500 group-hover:scale-[1.03]"
          />
        </div>
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden rounded-[2rem] ${tileTone(project)} shadow-[0_22px_54px_rgba(31,49,39,0.1)]`}>
      <div className={`relative ${project.slug === "gas-puff-release-mechanism" || project.slug === "redwood-charcuterie-board" ? "aspect-[7/5]" : "aspect-[6/5]"}`}>
        {project.group === "plasma" ? (
          <PlasmaArt />
        ) : project.group === "experiments" ? (
          <ExperimentArt />
        ) : (
          <EngineeringArt />
        )}
      </div>
    </div>
  );
}

function SkillChips({
  skills,
  className = ""
}: {
  skills: string[];
  className?: string;
}) {
  return (
    <ul className={`flex flex-wrap gap-2 ${className}`}>
      {skills.map((skill) => (
        <li
          key={skill}
          className="project-skill-chip rounded-full border px-3 py-1 text-[0.75rem] font-semibold uppercase tracking-[0.12em]"
        >
          {skill}
        </li>
      ))}
    </ul>
  );
}

function ProjectMarkdown({ content, className = "" }: { content: string; className?: string }) {
  return (
    <div className={`${PROJECT_MARKDOWN_CLASS} ${className}`}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeSanitize]}>
        {content}
      </ReactMarkdown>
    </div>
  );
}

function ProjectCard({
  project,
  onOpen,
  palette
}: {
  project: ProjectEntry;
  onOpen: (project: ProjectEntry) => void;
  palette?: ProjectPalette | null;
}) {
  return (
    <button
      type="button"
      onClick={() => onOpen(project)}
      aria-label={`Open project: ${project.title}`}
      className="group block w-full break-inside-avoid rounded-[2rem] text-center transition duration-300 ease-out hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70 focus-visible:ring-offset-4 focus-visible:ring-offset-bg"
    >
      <div className="overflow-hidden rounded-[2rem]">
        <TileArt project={project} palette={palette} variant="grid" />
      </div>

      <div className="mt-3 rounded-[1.35rem] border border-border/75 bg-[color:color-mix(in_srgb,var(--surface)_92%,white_8%)] px-4 py-4 shadow-[0_16px_36px_rgba(31,43,36,0.1)] backdrop-blur-md">
        <h2 className="text-[1.15rem] font-semibold leading-tight text-text md:text-[1.3rem]">{project.title}</h2>
        <div className="grid transition-[grid-template-rows,opacity] duration-300 ease-out [grid-template-rows:0fr] opacity-0 group-hover:[grid-template-rows:1fr] group-hover:opacity-100 group-focus-visible:[grid-template-rows:1fr] group-focus-visible:opacity-100">
          <div className="overflow-hidden">
            <SkillChips skills={project.skills} className="mt-3 justify-center" />
          </div>
        </div>
      </div>
    </button>
  );
}

function ProjectModal({
  project,
  onClose,
  palette
}: {
  project: ProjectEntry | null;
  onClose: () => void;
  palette?: ProjectPalette | null;
}) {
  useEffect(() => {
    if (!project) return;

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose, project]);

  if (!project) return null;

  const groupTitle = getProjectGroupTitle(project.group);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[rgba(16,23,19,0.48)] px-2 py-3 backdrop-blur-[5px] sm:px-4 sm:py-6" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={`project-title-${project.slug}`}
        className="max-h-[calc(100dvh-1.5rem)] w-full max-w-5xl overflow-y-auto rounded-[1.5rem] border border-border/75 bg-[color:color-mix(in_srgb,var(--surface)_94%,white_6%)] shadow-[0_32px_90px_rgba(14,21,17,0.26)] sm:max-h-[calc(100dvh-3rem)] sm:rounded-[2rem]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="grid lg:grid-cols-[1.05fr_0.95fr] lg:divide-x lg:divide-border/70">
          <TileArt project={project} palette={palette} />

          <div className="p-4 sm:p-6 md:p-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="field-note-label">{groupTitle}</p>
                <h2 id={`project-title-${project.slug}`} className="mt-2 text-2xl font-semibold leading-tight text-text sm:mt-3 sm:text-3xl md:text-4xl">
                  {project.title}
                </h2>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="min-h-11 rounded-full border border-border/75 px-3 py-2 text-sm font-semibold uppercase tracking-[0.12em] text-accent-ink transition hover:border-accent/60 hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/70 sm:px-4 sm:text-[1.125rem] sm:tracking-[0.16em]"
              >
                Close
              </button>
            </div>

            <ProjectMarkdown content={project.summary} className="mt-6 md:text-base" />

            <div className="field-note-rule mt-6" />

            <div className="mt-6">
              <p className="field-note-label">Skills</p>
              <SkillChips skills={project.skills} className="mt-3" />
            </div>

            <div className="mt-6">
              <p className="field-note-label">Project Note</p>
              <ProjectMarkdown content={project.detailNote} className="mt-2 md:text-base" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ProjectsGallery({ items = projects }: ProjectGalleryProps) {
  const [activeProject, setActiveProject] = useState<ProjectEntry | null>(null);
  const [palettes, setPalettes] = useState<Record<string, ProjectPalette>>({});
  const sortedItems = orderedProjects(items);

  useEffect(() => {
    let cancelled = false;

    const loadPalettes = async () => {
      const imageProjects = items.filter((item) => item.imageSrc);
      const entries = await Promise.all(
        imageProjects.map(async (item) => {
          const palette = await extractProjectPalette(item.imageSrc!);
          return palette ? [item.slug, palette] : null;
        })
      );

      if (cancelled) {
        return;
      }

      setPalettes(Object.fromEntries(entries.filter((entry): entry is [string, ProjectPalette] => Boolean(entry))));
    };

    void loadPalettes();

    return () => {
      cancelled = true;
    };
  }, [items]);

  return (
    <>
      <div
        className="mx-auto"
        style={{
          columnWidth: "19.5rem",
          columnGap: "1.5rem"
        }}
      >
        {sortedItems.map((project) => (
          <div key={project.slug} className="mb-6 break-inside-avoid">
            <ProjectCard project={project} onOpen={setActiveProject} palette={palettes[project.slug]} />
          </div>
        ))}
      </div>

      <ProjectModal
        project={activeProject}
        onClose={() => setActiveProject(null)}
        palette={activeProject ? palettes[activeProject.slug] : undefined}
      />
    </>
  );
}

"use client";

import { CSSProperties } from "react";
import type { DeskObject } from "../../content/aboutDesk";

type DeskLayout = {
  buttonClassName: string;
  kind:
    | "badge"
    | "tokamak"
    | "notebook"
    | "laptop"
    | "roadmap"
    | "climbing"
    | "books"
    | "proofs";
};

type DeskSceneV2Props = {
  objects: DeskObject[];
  selectedId: string;
  onSelect: (id: string) => void;
};

const palette = {
  rose: "#E4B3BA",
  cream: "#F4E2D9",
  sand: "#DFDBD3",
  sage: "#B4C5B4",
  slate: "#4E5759"
};

const DESK_LAYOUT: Record<string, DeskLayout> = {
  "lab-notebook": { buttonClassName: "left-[10%] top-[11%] h-[29%] w-[24%]", kind: "notebook" },
  "roadmap-note": { buttonClassName: "left-[40%] top-[14%] h-[17%] w-[15%]", kind: "roadmap" },
  "book-stack": { buttonClassName: "left-[67%] top-[11%] h-[25%] w-[23%]", kind: "books" },
  "laptop-terminal": { buttonClassName: "left-[35%] top-[38%] h-[31%] w-[30%]", kind: "laptop" },
  "climbing-gear": { buttonClassName: "left-[9%] top-[66%] h-[22%] w-[24%]", kind: "climbing" },
  "proof-pages": { buttonClassName: "left-[67%] top-[66%] h-[22%] w-[23%]", kind: "proofs" }
};

function DeskObjectShape({ kind, selected }: { kind: DeskLayout["kind"]; selected: boolean }) {
  const stroke = selected ? `${palette.slate}E8` : `${palette.slate}75`;
  const baseShadow = "0 3px 7px rgba(78,87,89,0.18)";
  const glow = selected ? `${baseShadow}, 0 0 0 2px ${palette.sage}` : baseShadow;

  if (kind === "badge") {
    return (
      <div
        className="absolute inset-0 overflow-hidden rounded-xl border"
        style={{
          borderColor: stroke,
          boxShadow: glow,
          background: `linear-gradient(170deg, ${palette.cream}FA 0%, ${palette.sand}E8 64%, ${palette.slate}12 100%)`
        }}
      >
        <div className="absolute inset-x-[6%] top-[4%] h-[7%] rounded-full" style={{ backgroundColor: `${palette.cream}AA` }} />
        <div className="absolute left-[44%] top-[3%] h-[10%] w-[12%] rounded-b-md border border-t-0" style={{ borderColor: `${palette.slate}58`, background: `linear-gradient(180deg, ${palette.sand}D4 0%, ${palette.slate}20 100%)` }} />
        <div className="absolute left-[47%] -top-[8%] h-[11%] w-[2.5%] rounded-full" style={{ backgroundColor: `${palette.slate}55` }} />
        <div className="absolute left-[50.5%] -top-[8%] h-[11%] w-[2.5%] rounded-full" style={{ backgroundColor: `${palette.slate}55` }} />
        <div className="absolute left-[12%] right-[12%] top-[15%] h-[22%] rounded-md border" style={{ borderColor: `${palette.slate}52`, background: `linear-gradient(180deg, ${palette.sand}EE 0%, ${palette.sand}C8 100%)` }} />
        <div className="absolute left-[17%] top-[20%] h-[12%] w-[12%] rounded-full border" style={{ borderColor: `${palette.slate}3C`, backgroundColor: `${palette.cream}EE` }} />
        <div className="absolute left-[20.5%] top-[23%] h-[6%] w-[6%] rounded-full" style={{ backgroundColor: `${palette.slate}2D` }} />
        <div className="absolute left-[33%] right-[14%] top-[19%] h-[4.5%] rounded-sm" style={{ backgroundColor: `${palette.slate}30` }} />
        <div className="absolute left-[33%] right-[18%] top-[27%] h-[3.5%] rounded-sm" style={{ backgroundColor: `${palette.slate}25` }} />
        <div className="absolute left-[13%] right-[13%] top-[41%] h-[12%] rounded-sm" style={{ backgroundColor: `${palette.slate}26` }} />
        <div className="absolute left-[13%] right-[28%] top-[58%] h-[8%] rounded-sm" style={{ backgroundColor: `${palette.slate}30` }} />
        <div className="absolute left-[13%] right-[34%] top-[72%] h-[8%] rounded-sm" style={{ backgroundColor: `${palette.slate}30` }} />
        <div
          className="absolute left-[13%] right-[13%] bottom-[12%] h-[7%] rounded-sm"
          style={{
            backgroundImage: "repeating-linear-gradient(90deg, rgba(78,87,89,0.65) 0 2px, transparent 2px 4px)"
          }}
        />
        <div className="absolute right-[9%] top-[10%] h-[78%] w-[6%] rounded-r-lg" style={{ background: `linear-gradient(180deg, ${palette.slate}18 0%, ${palette.slate}06 100%)` }} />
        <div className="absolute inset-x-[11%] bottom-[8%] h-[5%] rounded-full" style={{ backgroundColor: `${palette.slate}0E` }} />
      </div>
    );
  }

  if (kind === "tokamak") {
    return (
      <div
        className="absolute inset-0 overflow-hidden rounded-xl border"
        style={{
          borderColor: stroke,
          boxShadow: glow,
          background: `linear-gradient(165deg, ${palette.cream}FC 0%, ${palette.sand}D4 100%)`
        }}
      >
        <div className="absolute left-[10%] right-[10%] top-[12%] h-[76%] rounded-lg border" style={{ borderColor: `${palette.slate}38`, background: `linear-gradient(180deg, ${palette.sand}C4 0%, ${palette.sand}90 100%)` }} />
        <div
          className="absolute left-[12%] right-[12%] top-[14%] bottom-[14%] rounded-md"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(78,87,89,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(78,87,89,0.05) 1px, transparent 1px)",
            backgroundSize: "16px 16px"
          }}
        />
        <div className="absolute right-[10%] top-[12%] h-[10%] w-[10%] border-l border-b" style={{ borderColor: `${palette.slate}48`, backgroundColor: `${palette.cream}D4` }} />
        <div className="absolute left-[24%] top-[34%] h-[33%] w-[52%] rounded-full border-[2px]" style={{ borderColor: `${palette.slate}82` }} />
        <div className="absolute left-[26%] top-[36%] h-[29%] w-[48%] rounded-full border" style={{ borderColor: `${palette.slate}2B` }} />
        <div className="absolute left-[31%] top-[41%] h-[19%] w-[38%] rounded-full border-[2px]" style={{ borderColor: `${palette.rose}BD` }} />
        <div className="absolute left-[35%] top-[45%] h-[11%] w-[30%] rounded-full" style={{ backgroundColor: `${palette.rose}1F` }} />
        <div className="absolute left-[22%] top-[32%] h-[8%] w-[4%] rounded-sm border" style={{ borderColor: `${palette.slate}70`, backgroundColor: `${palette.sage}88` }} />
        <div className="absolute left-[74%] top-[47%] h-[8%] w-[4%] rounded-sm border" style={{ borderColor: `${palette.slate}70`, backgroundColor: `${palette.sage}88` }} />
        <div className="absolute left-[47%] top-[24%] h-[4%] w-[7%] rounded-sm border" style={{ borderColor: `${palette.slate}70`, backgroundColor: `${palette.sage}88` }} />
        <div className="absolute left-[47%] top-[66%] h-[4%] w-[7%] rounded-sm border" style={{ borderColor: `${palette.slate}70`, backgroundColor: `${palette.sage}88` }} />
        <div className="absolute left-[20%] top-[29%] h-[2%] w-[16%] -rotate-12 rounded-sm" style={{ backgroundColor: `${palette.slate}60` }} />
        <div className="absolute left-[52%] top-[58%] h-[2%] w-[15%] rotate-12 rounded-sm" style={{ backgroundColor: `${palette.slate}60` }} />
        <div className="absolute left-[62%] top-[26%] h-[3%] w-[17%] -rotate-12 rounded-sm" style={{ backgroundColor: `${palette.slate}60` }} />
        <div className="absolute left-[66%] top-[23%] h-[8%] w-[8%] rounded-sm border" style={{ borderColor: `${palette.slate}58`, backgroundColor: `${palette.cream}E2` }} />
        <div className="absolute left-[16%] top-[71%] h-[2%] w-[3%] rounded-sm" style={{ backgroundColor: `${palette.slate}58` }} />
        <div className="absolute left-[17%] right-[17%] top-[76%] h-[6%] rounded-sm" style={{ backgroundColor: `${palette.slate}33` }} />
        <div className="absolute left-[17%] right-[17%] top-[82%] h-[2%] rounded-sm" style={{ backgroundColor: `${palette.slate}1C` }} />
      </div>
    );
  }

  if (kind === "notebook") {
    return (
      <div
        className="absolute inset-0 overflow-hidden rounded-2xl border"
        style={{ borderColor: stroke, boxShadow: glow, background: `linear-gradient(180deg, ${palette.cream}FE 0%, ${palette.cream}E8 100%)`, transform: "rotate(-3deg)" }}
      >
        <div className="absolute inset-x-[8%] top-[7%] h-[3%] rounded-full" style={{ backgroundColor: `${palette.cream}B0` }} />
        <div className="absolute inset-y-[10%] left-[9%] w-[3%] rounded-md" style={{ backgroundColor: `${palette.slate}12` }} />
        <div className="absolute left-[10.5%] top-[14%] h-[6%] w-[1.2%] rounded-full" style={{ backgroundColor: `${palette.slate}58` }} />
        <div className="absolute left-[10.5%] top-[26%] h-[6%] w-[1.2%] rounded-full" style={{ backgroundColor: `${palette.slate}58` }} />
        <div className="absolute left-[10.5%] top-[38%] h-[6%] w-[1.2%] rounded-full" style={{ backgroundColor: `${palette.slate}58` }} />
        <div className="absolute left-[10.5%] top-[50%] h-[6%] w-[1.2%] rounded-full" style={{ backgroundColor: `${palette.slate}58` }} />
        <div className="absolute left-[10.5%] top-[62%] h-[6%] w-[1.2%] rounded-full" style={{ backgroundColor: `${palette.slate}58` }} />
        <div className="absolute left-[10.5%] top-[74%] h-[6%] w-[1.2%] rounded-full" style={{ backgroundColor: `${palette.slate}58` }} />
        <div className="absolute inset-y-[10%] left-[16%] w-[2px]" style={{ backgroundColor: `${palette.rose}A8` }} />
        <div className="absolute inset-x-[23%] top-[20%] h-[2px]" style={{ backgroundColor: `${palette.slate}2C` }} />
        <div className="absolute inset-x-[23%] top-[34%] h-[2px]" style={{ backgroundColor: `${palette.slate}26` }} />
        <div className="absolute inset-x-[23%] top-[48%] h-[2px]" style={{ backgroundColor: `${palette.slate}26` }} />
        <div className="absolute inset-x-[23%] top-[62%] h-[2px]" style={{ backgroundColor: `${palette.slate}26` }} />
        <div className="absolute inset-x-[23%] top-[76%] h-[2px]" style={{ backgroundColor: `${palette.slate}24` }} />
        <div className="absolute left-[24%] top-[14%] h-[9%] w-[48%] rounded-sm border" style={{ borderColor: `${palette.slate}2D`, backgroundColor: `${palette.sand}AE` }} />
        <div className="absolute left-[26%] top-[56%] h-[2px] w-[34%] rotate-[7deg]" style={{ backgroundColor: `${palette.slate}50` }} />
        <div className="absolute right-[0] top-[10%] h-[80%] w-[4%] rounded-r-lg" style={{ backgroundColor: `${palette.slate}14` }} />
        <div className="absolute right-[2%] top-[14%] h-[8%] w-[1.5%] rounded-full" style={{ backgroundColor: `${palette.slate}30` }} />
        <div className="absolute right-[2%] top-[28%] h-[8%] w-[1.5%] rounded-full" style={{ backgroundColor: `${palette.slate}30` }} />
        <div className="absolute right-[2%] top-[42%] h-[8%] w-[1.5%] rounded-full" style={{ backgroundColor: `${palette.slate}30` }} />
        <div className="absolute right-[0] top-[0] h-[14%] w-[14%] border-l border-b" style={{ borderColor: `${palette.slate}22`, backgroundColor: `${palette.cream}D8` }} />
      </div>
    );
  }

  if (kind === "laptop") {
    return (
      <div className="absolute inset-0 overflow-hidden rounded-xl border" style={{ borderColor: stroke, boxShadow: glow, backgroundColor: `${palette.sand}A0` }}>
        <div className="absolute inset-x-[9%] top-[10%] h-[56%] rounded-md border" style={{ borderColor: `${palette.slate}65`, background: `linear-gradient(170deg, ${palette.slate}EC 0%, ${palette.slate}C5 100%)` }} />
        <div className="absolute left-1/2 top-[14%] h-[2%] w-[2%] -translate-x-1/2 rounded-full" style={{ backgroundColor: `${palette.cream}A0` }} />
        <div className="absolute inset-x-[12%] top-[12%] h-[24%] rounded-t-md" style={{ background: "linear-gradient(145deg, rgba(244,226,217,0.22) 0%, rgba(244,226,217,0) 100%)" }} />
        <div className="absolute left-[14%] right-[14%] top-[16%] h-[5%] rounded-sm" style={{ backgroundColor: `${palette.slate}80` }} />
        <div className="absolute left-[15%] top-[17%] h-[2.2%] w-[2.2%] rounded-full" style={{ backgroundColor: `${palette.rose}A8` }} />
        <div className="absolute left-[18.5%] top-[17%] h-[2.2%] w-[2.2%] rounded-full" style={{ backgroundColor: `${palette.sage}AA` }} />
        <div className="absolute left-[22%] top-[17%] h-[2.2%] w-[2.2%] rounded-full" style={{ backgroundColor: `${palette.cream}B8` }} />
        <div className="absolute left-[17%] right-[46%] top-[30%] h-[4%] rounded-sm" style={{ backgroundColor: `${palette.sage}C0` }} />
        <div className="absolute left-[17%] right-[38%] top-[37%] h-[4%] rounded-sm" style={{ backgroundColor: `${palette.cream}C6` }} />
        <div className="absolute left-[17%] right-[44%] top-[44%] h-[4%] rounded-sm" style={{ backgroundColor: `${palette.cream}A8` }} />
        <div className="absolute left-[17%] right-[17%] top-[22%] h-[6%] rounded-sm" style={{ backgroundColor: `${palette.sage}B9` }} />
        <div className="absolute left-[17%] right-[27%] top-[32%] h-[6%] rounded-sm" style={{ backgroundColor: `${palette.cream}C8` }} />
        <div className="absolute left-[17%] right-[35%] top-[42%] h-[6%] rounded-sm" style={{ backgroundColor: `${palette.cream}A6` }} />
        <div className="absolute inset-x-[16%] top-[70%] h-[18%] rounded-md border" style={{ borderColor: `${palette.slate}58`, background: `linear-gradient(180deg, ${palette.sand}F0 0%, ${palette.sand}D4 100%)` }} />
        <div
          className="absolute left-[22%] right-[22%] top-[74%] h-[7%] rounded-sm"
          style={{
            backgroundColor: `${palette.slate}18`,
            backgroundImage: "repeating-linear-gradient(90deg, rgba(78,87,89,0.34) 0 6px, rgba(78,87,89,0.08) 6px 8px)"
          }}
        />
        <div className="absolute left-[19%] right-[19%] top-[84%] h-[2%] rounded-full" style={{ backgroundColor: `${palette.slate}3A` }} />
        <div className="absolute left-[22%] right-[22%] top-[72%] h-[1%]" style={{ backgroundColor: `${palette.slate}35` }} />
        <div className="absolute left-[21%] right-[21%] top-[79%] h-[1%]" style={{ backgroundColor: `${palette.slate}30` }} />
        <div className="absolute left-[24%] right-[24%] top-[76%] h-[1%]" style={{ backgroundColor: `${palette.slate}24` }} />
      </div>
    );
  }

  if (kind === "roadmap") {
    return (
      <div
        className="absolute inset-0 overflow-hidden rounded-md border"
        style={{ borderColor: stroke, boxShadow: glow, background: `linear-gradient(170deg, ${palette.rose}EC 0%, ${palette.rose}D1 100%)`, transform: "rotate(3deg)" }}
      >
        <div className="absolute left-[26%] top-[5%] h-[8%] w-[48%] rounded-sm border" style={{ borderColor: `${palette.slate}2A`, backgroundColor: `${palette.cream}D6` }} />
        <div className="absolute left-[44%] top-[8%] h-[9%] w-[12%] rounded-full border" style={{ borderColor: `${palette.slate}6A`, backgroundColor: `${palette.sand}D8` }} />
        <div className="absolute left-[18%] top-[28%] h-[6%] w-[6%] rounded-full border" style={{ borderColor: `${palette.slate}65`, backgroundColor: `${palette.cream}D9` }} />
        <div className="absolute left-[18%] top-[46%] h-[6%] w-[6%] rounded-full border" style={{ borderColor: `${palette.slate}65`, backgroundColor: `${palette.cream}D9` }} />
        <div className="absolute left-[18%] top-[63%] h-[6%] w-[6%] rounded-full border" style={{ borderColor: `${palette.slate}65`, backgroundColor: `${palette.cream}D9` }} />
        <div className="absolute inset-x-[15%] top-[25%] h-[10%] rounded-sm" style={{ backgroundColor: `${palette.slate}2A` }} />
        <div className="absolute inset-x-[15%] top-[45%] h-[8%] rounded-sm" style={{ backgroundColor: `${palette.slate}2A` }} />
        <div className="absolute inset-x-[15%] top-[62%] h-[8%] rounded-sm" style={{ backgroundColor: `${palette.slate}2A` }} />
        <div className="absolute left-[74%] top-[66%] h-[20%] w-[18%] border-l border-t" style={{ borderColor: `${palette.slate}35` }} />
        <div className="absolute inset-x-[16%] bottom-[9%] h-[4%] rounded-full" style={{ backgroundColor: `${palette.slate}10` }} />
      </div>
    );
  }

  if (kind === "climbing") {
    return (
      <div className="absolute inset-0 overflow-hidden rounded-xl border" style={{ borderColor: stroke, boxShadow: glow, background: `linear-gradient(165deg, ${palette.sand}E8 0%, ${palette.sand}C2 100%)` }}>
        <div className="absolute left-[9%] top-[20%] h-[62%] w-[60%] rounded-full border-[3px]" style={{ borderColor: `${palette.sage}D1`, background: "radial-gradient(circle at 30% 28%, rgba(244,226,217,0.28) 0%, rgba(244,226,217,0) 64%)" }} />
        <div className="absolute left-[16%] top-[27%] h-[48%] w-[46%] rounded-full border-[3px]" style={{ borderColor: `${palette.cream}EE` }} />
        <div className="absolute left-[11%] top-[24%] h-[54%] w-[56%] rounded-full border-[2px] border-dashed" style={{ borderColor: `${palette.slate}20` }} />
        <div
          className="absolute left-[13%] top-[26%] h-[50%] w-[52%] rounded-full"
          style={{
            backgroundImage: "repeating-conic-gradient(from 0deg, rgba(78,87,89,0.15) 0deg 10deg, transparent 10deg 20deg)"
          }}
        />
        <div className="absolute right-[14%] top-[30%] h-[34%] w-[22%] rounded-full border-[2px]" style={{ borderColor: `${palette.slate}88`, background: `linear-gradient(180deg, ${palette.slate}2A 0%, ${palette.slate}18 100%)` }} />
        <div className="absolute right-[18%] top-[34%] h-[3%] w-[13%] -rotate-12 rounded-full" style={{ backgroundColor: `${palette.slate}72` }} />
        <div className="absolute right-[18%] top-[42%] h-[2%] w-[12%] rounded-full" style={{ backgroundColor: `${palette.cream}90` }} />
        <div className="absolute right-[21%] top-[48%] h-[6%] w-[2%] rounded-full" style={{ backgroundColor: `${palette.cream}95` }} />
      </div>
    );
  }

  if (kind === "books") {
    return (
      <div className="absolute inset-0 overflow-hidden rounded-xl border" style={{ borderColor: stroke, boxShadow: glow, background: `linear-gradient(170deg, ${palette.cream}E8 0%, ${palette.cream}D2 100%)` }}>
        <div className="absolute inset-x-[19%] top-[12%] h-[14%] rounded-md border" style={{ borderColor: `${palette.slate}58`, background: `linear-gradient(180deg, ${palette.rose}DC 0%, ${palette.rose}C2 100%)` }} />
        <div className="absolute inset-x-[14%] top-[31%] h-[19%] rounded-md border" style={{ borderColor: `${palette.slate}58`, background: `linear-gradient(180deg, ${palette.sage}D2 0%, ${palette.sage}AF 100%)` }} />
        <div className="absolute inset-x-[9%] top-[55%] h-[27%] rounded-md border" style={{ borderColor: `${palette.slate}58`, background: `linear-gradient(180deg, ${palette.sand}F8 0%, ${palette.sand}DD 100%)` }} />

        <div className="absolute left-[21%] top-[14.5%] h-[8%] w-[3.5%] rounded-sm" style={{ backgroundColor: `${palette.slate}24` }} />
        <div className="absolute left-[16%] top-[36%] h-[10%] w-[3.8%] rounded-sm" style={{ backgroundColor: `${palette.slate}24` }} />
        <div className="absolute left-[11.5%] top-[61%] h-[14%] w-[4.2%] rounded-sm" style={{ backgroundColor: `${palette.slate}24` }} />

        <div className="absolute left-[70%] top-[10%] h-[66%] w-[15%] rotate-[13deg] rounded-md border" style={{ borderColor: `${palette.slate}62`, background: `linear-gradient(180deg, ${palette.cream}EA 0%, ${palette.sand}D6 100%)` }} />
        <div className="absolute left-[73%] top-[14%] h-[58%] w-[2.8%] rotate-[13deg] rounded-sm" style={{ backgroundColor: `${palette.rose}B8` }} />
        <div className="absolute left-[77.5%] top-[17%] h-[49%] w-[5.5%] rotate-[13deg] rounded-sm" style={{ backgroundColor: `${palette.cream}D5` }} />

        <div className="absolute left-[26%] top-[16%] h-[1.4%] w-[14%] -rotate-[8deg] rounded-full" style={{ backgroundColor: `${palette.slate}50` }} />
        <div className="absolute left-[27.5%] top-[19%] h-[1.4%] w-[11%] rotate-[7deg] rounded-full" style={{ backgroundColor: `${palette.slate}44` }} />
        <div className="absolute left-[21%] top-[38%] h-[1.4%] w-[15%] -rotate-[6deg] rounded-full" style={{ backgroundColor: `${palette.slate}4F` }} />
        <div className="absolute left-[22.5%] top-[41.5%] h-[1.4%] w-[12%] rotate-[6deg] rounded-full" style={{ backgroundColor: `${palette.slate}45` }} />
        <div className="absolute left-[16%] top-[63.5%] h-[1.6%] w-[17%] -rotate-[5deg] rounded-full" style={{ backgroundColor: `${palette.slate}50` }} />
        <div className="absolute left-[18%] top-[68%] h-[1.6%] w-[13%] rotate-[5deg] rounded-full" style={{ backgroundColor: `${palette.slate}46` }} />
        <div className="absolute left-[75.5%] top-[22%] h-[1.3%] w-[5.5%] rotate-[16deg] rounded-full" style={{ backgroundColor: `${palette.slate}4A` }} />
        <div className="absolute left-[75.5%] top-[26%] h-[1.3%] w-[4.3%] rotate-[10deg] rounded-full" style={{ backgroundColor: `${palette.slate}40` }} />

        <div className="absolute inset-y-[12%] right-[6.5%] w-[4%] rounded-r-md" style={{ backgroundColor: `${palette.slate}11` }} />
      </div>
    );
  }

  return (
    <div className="absolute inset-0 overflow-hidden rounded-xl border" style={{ borderColor: stroke, boxShadow: glow, background: `linear-gradient(170deg, ${palette.cream}FA 0%, ${palette.sand}D6 100%)` }}>
      <div className="absolute left-[9%] right-[16%] top-[10%] h-[72%] rounded-md border" style={{ borderColor: `${palette.slate}4A`, backgroundColor: `${palette.cream}FB` }} />
      <div className="absolute left-[13%] right-[12%] top-[14%] h-[72%] rounded-md border" style={{ borderColor: `${palette.slate}30`, backgroundColor: `${palette.cream}F4` }} />
      <div className="absolute inset-x-[20%] top-[24%] h-[2px]" style={{ backgroundColor: `${palette.slate}28` }} />
      <div className="absolute inset-x-[20%] top-[37%] h-[2px]" style={{ backgroundColor: `${palette.slate}24` }} />
      <div className="absolute inset-x-[20%] top-[50%] h-[2px]" style={{ backgroundColor: `${palette.slate}24` }} />
      <div className="absolute inset-x-[20%] top-[63%] h-[2px]" style={{ backgroundColor: `${palette.slate}24` }} />
      <div className="absolute inset-x-[24%] top-[78%] h-[6%] rounded-sm" style={{ backgroundColor: `${palette.rose}B8` }} />
      <div className="absolute left-[68%] top-[28%] h-[4%] w-[9%] rotate-12 rounded-sm" style={{ backgroundColor: `${palette.rose}AA` }} />
      <div className="absolute left-[62%] top-[46%] h-[4%] w-[13%] -rotate-12 rounded-sm" style={{ backgroundColor: `${palette.rose}8F` }} />
      <div className="absolute right-[12%] top-[12%] h-[14%] w-[14%] border-l border-b" style={{ borderColor: `${palette.slate}35`, backgroundColor: `${palette.cream}DE` }} />
      <div className="absolute left-[16%] right-[18%] bottom-[10%] h-[5%] rounded-full" style={{ backgroundColor: `${palette.slate}0F` }} />
    </div>
  );
}

export function DeskSceneV2({ objects, selectedId, onSelect }: DeskSceneV2Props) {
  return (
    <div
      className="relative aspect-[16/10] overflow-hidden rounded-3xl border shadow-soft"
      style={{
        borderColor: `${palette.slate}2D`,
        background: `linear-gradient(160deg, ${palette.cream} 0%, ${palette.sand} 55%, ${palette.cream} 100%)`
      }}
    >
      <svg
        viewBox="0 0 1000 620"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <pattern id="deskTexture" width="20" height="20" patternUnits="userSpaceOnUse">
            <circle cx="3" cy="4" r="0.6" fill="rgba(78,87,89,0.09)" />
            <circle cx="14" cy="11" r="0.5" fill="rgba(78,87,89,0.07)" />
            <circle cx="9" cy="18" r="0.4" fill="rgba(78,87,89,0.06)" />
          </pattern>
        </defs>
        <rect x="0" y="0" width="1000" height="620" fill="url(#deskTexture)" />
      </svg>

      {objects.map((item) => {
        const layout = DESK_LAYOUT[item.id];
        if (!layout) return null;
        const selected = item.id === selectedId;

        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item.id)}
            className={`group absolute ${layout.buttonClassName} ${selected ? "z-30" : "z-10"} rounded-xl outline-none transition duration-200 motion-reduce:transition-none motion-safe:hover:z-40 motion-safe:hover:-translate-y-[1px] motion-safe:hover:shadow-lg focus-visible:z-40 focus-visible:ring-2 focus-visible:ring-offset-2`}
            style={
              {
                "--tw-ring-color": palette.slate,
                "--tw-ring-offset-color": palette.cream
              } as CSSProperties
            }
            aria-label={`Open ${item.title}`}
            aria-pressed={selected}
          >
            <span
              className="pointer-events-none absolute -top-8 left-1/2 z-50 hidden -translate-x-1/2 rounded-md border px-2 py-1 text-xs font-semibold opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100 md:block"
              style={{ backgroundColor: palette.cream, borderColor: `${palette.slate}66`, color: palette.slate }}
            >
              {item.label}
            </span>
            <span
              className="pointer-events-none absolute -bottom-7 left-1/2 z-50 -translate-x-1/2 rounded-md border px-2 py-0.5 text-[10px] font-semibold md:hidden"
              style={{ backgroundColor: palette.cream, borderColor: `${palette.slate}55`, color: palette.slate }}
            >
              {item.label}
            </span>
            <DeskObjectShape kind={layout.kind} selected={selected} />
          </button>
        );
      })}
    </div>
  );
}

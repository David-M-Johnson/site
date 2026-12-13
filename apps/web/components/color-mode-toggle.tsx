"use client";

import { useEffect, useState } from "react";
import {
  COLOR_MODE_STORAGE_KEY,
  DAY_ICON,
  NIGHT_ICON,
  type ColorMode
} from "../lib/color-mode";

function readCurrentMode(): ColorMode {
  if (typeof document !== "undefined") {
    const applied = document.documentElement.dataset.colorMode;
    if (applied === "night" || applied === "day") {
      return applied;
    }
  }

  if (typeof window !== "undefined") {
    try {
      const stored = window.localStorage.getItem(COLOR_MODE_STORAGE_KEY);
      if (stored === "night") {
        return "night";
      }
    } catch {}
  }

  return "day";
}

function updateFavicons(mode: ColorMode) {
  if (typeof document === "undefined") return;

  const href = mode === "night" ? NIGHT_ICON : DAY_ICON;
  const selectors = ["link[rel='icon']", "link[rel='shortcut icon']", "link[rel='apple-touch-icon']"];

  let updated = false;
  selectors.forEach((selector) => {
    document.querySelectorAll<HTMLLinkElement>(selector).forEach((link) => {
      link.href = href;
      updated = true;
    });
  });

  if (!updated) {
    const link = document.createElement("link");
    link.rel = "icon";
    link.type = "image/png";
    link.href = href;
    document.head.appendChild(link);
  }
}

function applyMode(mode: ColorMode) {
  if (typeof document === "undefined") return;
  const isNight = mode === "night";
  document.body.classList.toggle("night", isNight);
  document.documentElement.classList.toggle("night", isNight);
  document.body.dataset.colorMode = mode;
  document.documentElement.dataset.colorMode = mode;
  updateFavicons(mode);
}

export function ColorModeToggle() {
  const [mode, setMode] = useState<ColorMode>(() => readCurrentMode());

  useEffect(() => {
    const initialMode = readCurrentMode();
    setMode(initialMode);
    applyMode(initialMode);
  }, []);

  const isNight = mode === "night";

  const toggle = () => {
    const nextMode: ColorMode = isNight ? "day" : "night";
    setMode(nextMode);
    applyMode(nextMode);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(COLOR_MODE_STORAGE_KEY, nextMode);
    }
  };

  return (
    <button
      suppressHydrationWarning
      type="button"
      onClick={toggle}
      aria-pressed={isNight}
      aria-label={`Switch to ${isNight ? "day" : "night"} mode`}
      className="color-mode-toggle whitespace-nowrap rounded-full px-3 py-2 text-sm font-semibold"
    >
      <span className="color-mode-toggle-day" aria-hidden={isNight}>
        ☀ Day
      </span>
      <span className="color-mode-toggle-night" aria-hidden={!isNight}>
        ☾ Night
      </span>
    </button>
  );
}

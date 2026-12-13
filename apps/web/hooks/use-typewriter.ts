import { useCallback, useEffect, useMemo, useState } from "react";

type TypewriterPhase = "typing" | "holding" | "deleting" | "idle";

type UseTypewriterOptions = {
  phrases: string[];
  typingSpeedMs?: number;
  deletingSpeedMs?: number;
  holdMs?: number;
  betweenMs?: number;
  reducedMotionRotateMs?: number;
  enabled: boolean;
  reducedMotion?: boolean;
};

type UseTypewriterResult = {
  text: string;
  fullPhrase: string;
  index: number;
  phase: TypewriterPhase;
  next: () => void;
};

export function useTypewriter({
  phrases,
  typingSpeedMs = 45,
  deletingSpeedMs = 26,
  holdMs = 1100,
  betweenMs = 320,
  reducedMotionRotateMs = 6000,
  enabled,
  reducedMotion = false
}: UseTypewriterOptions): UseTypewriterResult {
  const safePhrases = useMemo(() => phrases.filter(Boolean), [phrases]);
  const [index, setIndex] = useState(0);
  const [text, setText] = useState("");
  const [phase, setPhase] = useState<TypewriterPhase>("idle");

  const phraseCount = safePhrases.length;
  const boundedIndex = phraseCount > 0 ? index % phraseCount : 0;
  const fullPhrase = safePhrases[boundedIndex] ?? "";

  const next = useCallback(() => {
    if (phraseCount === 0) return;
    setIndex((prev) => (prev + 1) % phraseCount);
    if (reducedMotion) {
      setText(safePhrases[(boundedIndex + 1) % phraseCount] ?? "");
      setPhase(enabled ? "holding" : "idle");
      return;
    }
    setText("");
    setPhase(enabled ? "typing" : "idle");
  }, [boundedIndex, enabled, phraseCount, reducedMotion, safePhrases]);

  useEffect(() => {
    if (phraseCount === 0) {
      setText("");
      setPhase("idle");
      return;
    }

    if (!enabled) {
      setPhase("idle");
      return;
    }

    if (reducedMotion) {
      setText(fullPhrase);
      setPhase("holding");
      const timer = window.setTimeout(() => {
        setIndex((prev) => (prev + 1) % phraseCount);
      }, reducedMotionRotateMs);
      return () => window.clearTimeout(timer);
    }

    if (phase === "idle") {
      setText("");
      setPhase("typing");
      return;
    }

    if (phase === "typing") {
      if (text.length >= fullPhrase.length) {
        setPhase("holding");
        return;
      }
      const timer = window.setTimeout(() => {
        setText(fullPhrase.slice(0, text.length + 1));
      }, typingSpeedMs);
      return () => window.clearTimeout(timer);
    }

    if (phase === "holding") {
      const timer = window.setTimeout(() => {
        setPhase("deleting");
      }, holdMs);
      return () => window.clearTimeout(timer);
    }

    if (text.length === 0) {
      const timer = window.setTimeout(() => {
        setIndex((prev) => (prev + 1) % phraseCount);
        setPhase("typing");
      }, betweenMs);
      return () => window.clearTimeout(timer);
    }

    const timer = window.setTimeout(() => {
      setText(fullPhrase.slice(0, text.length - 1));
    }, deletingSpeedMs);
    return () => window.clearTimeout(timer);
  }, [
    betweenMs,
    deletingSpeedMs,
    enabled,
    fullPhrase,
    holdMs,
    phase,
    phraseCount,
    reducedMotion,
    reducedMotionRotateMs,
    text.length,
    typingSpeedMs
  ]);

  return {
    text: reducedMotion && enabled ? fullPhrase : text,
    fullPhrase,
    index: boundedIndex,
    phase,
    next
  };
}

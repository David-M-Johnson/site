"use client";

import Image from "next/image";
import { FormEvent, KeyboardEvent, ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DaividLabel } from "./daivid-label";
import { ExamplePrompt } from "./example-prompt";
import { usePrefersReducedMotion } from "../../hooks/use-prefers-reduced-motion";
import { useTypewriter } from "../../hooks/use-typewriter";
import { DAVID_EMAIL, DAVID_EMAIL_MAILTO } from "../../lib/contact";

type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: Source[];
  kind?: "intro";
};

type Source = {
  label: string;
  path: string;
  section: string;
  chunk_id: string;
  score: number;
  snippet: string;
};

type ChatResponse = {
  answer: string;
  used_fallback: boolean;
  sources: Source[];
  trace_id: string;
};

type ChatClientProps = {
  mode?: "page" | "embedded";
};

class HttpStatusError extends Error {
  status: number;
  retryAfterSeconds?: number;

  constructor(message: string, status: number, retryAfterSeconds?: number) {
    super(message);
    this.name = "HttpStatusError";
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

const HISTORY_TURNS = 6;
const STREAMING_ENABLED = process.env.NEXT_PUBLIC_DAVID_CITE_STREAMING !== "0";
const DEFAULT_API_ORIGIN = "https://david-cite-api-gvyzwp77za-uk.a.run.app";
const API_ORIGIN = (process.env.NEXT_PUBLIC_API_ORIGIN || DEFAULT_API_ORIGIN).replace(/\/$/, "");
const STREAM_DEBUG = process.env.NODE_ENV !== "production";
const STREAM_RENDER_SLOWDOWN_MULTIPLIER = 1.3;
const STREAM_RENDER_MIN_DELAY_MS = 30;
const STREAM_RENDER_MAX_DELAY_MS = 220;
const STREAM_ANSWER_PREFIX = "Answer:";
const INTRO_MESSAGE =
  "Hello! Ask here about my interests and background, or email me at dmj68@cornell.edu to have a real conversation! I would love to hear from you.";
const INTRO_INITIAL_DELAY_MS = 500;
const INTRO_STREAM_DELAY_MS = 18;
const ASSISTANT_AVATAR_SRC = "/images/headshot_2026.jpg";
const COMPOSER_MIN_HEIGHT_PX = 52;
const COMPOSER_MAX_VIEWPORT_FRACTION = 0.34;
const EXAMPLE_PROMPTS = [
  "What kinds of roles are you looking for in NYC?",
  "How does your physics background connect to machine learning?",
  "What are you studying at Cornell Tech?",
  "What did you work on in plasma physics research?",
  "What is Sonnets of the City?",
  "Why do you memorize poetry?",
  "What have you been reading lately?"
];
function makeMessageId(): string {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function apiUrl(path: string): string {
  return `${API_ORIGIN}${path}`;
}

function stripStreamingAnswerPrefix(value: string): string {
  const withoutBom = value.replace(/^\uFEFF/, "");
  const trimmedStart = withoutBom.replace(/^\s+/, "");

  if (STREAM_ANSWER_PREFIX.startsWith(trimmedStart) && trimmedStart.length < STREAM_ANSWER_PREFIX.length) {
    return "";
  }

  if (trimmedStart.startsWith(STREAM_ANSWER_PREFIX)) {
    return trimmedStart.slice(STREAM_ANSWER_PREFIX.length).replace(/^\s+/, "");
  }

  return withoutBom;
}

function renderMessageContent(content: string): ReactNode {
  if (!content.includes(DAVID_EMAIL)) {
    return content;
  }

  const parts = content.split(DAVID_EMAIL);
  const nodes: ReactNode[] = [];

  for (let i = 0; i < parts.length; i += 1) {
    nodes.push(parts[i]);
    if (i < parts.length - 1) {
      nodes.push(
        <a
          key={`fallback-email-${i}`}
          href={DAVID_EMAIL_MAILTO}
          className="underline decoration-accent underline-offset-2 transition hover:text-accent-hover"
        >
          {DAVID_EMAIL}
        </a>
      );
    }
  }

  return nodes;
}

async function toHttpStatusError(response: Response, fallbackMessage: string): Promise<HttpStatusError> {
  const contentType = response.headers.get("Content-Type") || "";
  const raw = await response.text();
  let detail = fallbackMessage;

  if (contentType.includes("text/html")) {
    detail = process.env.NODE_ENV === "production"
      ? "The chat backend returned an unexpected HTML page."
      : "The chat backend returned an HTML page instead of an API response. Start the local API on http://127.0.0.1:8000.";
  } else if (raw) {
    try {
      const parsed = JSON.parse(raw) as { detail?: string };
      if (typeof parsed.detail === "string" && parsed.detail.trim()) {
        detail = parsed.detail.trim();
      } else {
        detail = raw.trim();
      }
    } catch {
      detail = raw.trim();
    }
  }

  const retryAfterHeader = response.headers.get("Retry-After");
  const retryAfterSeconds = retryAfterHeader ? Number.parseInt(retryAfterHeader, 10) : Number.NaN;
  if (response.status === 429 && Number.isFinite(retryAfterSeconds)) {
    detail = `${detail} Please wait ${retryAfterSeconds} second${retryAfterSeconds === 1 ? "" : "s"} and try again.`;
  }

  return new HttpStatusError(
    detail || fallbackMessage,
    response.status,
    Number.isFinite(retryAfterSeconds) ? retryAfterSeconds : undefined
  );
}

export function ChatClient({ mode = "page" }: ChatClientProps) {
  const introMessageIdRef = useRef(makeMessageId());
  const [messages, setMessages] = useState<Message[]>(() => [
    {
      id: introMessageIdRef.current,
      role: "assistant",
      content: "",
      kind: "intro"
    }
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [rateLimitUntilMs, setRateLimitUntilMs] = useState<number | null>(null);
  const [rateLimitTickMs, setRateLimitTickMs] = useState<number>(() => Date.now());
  const [activeAssistantId, setActiveAssistantId] = useState<string | null>(null);
  const [introStreamingId, setIntroStreamingId] = useState<string | null>(null);
  const [expandedSources, setExpandedSources] = useState<Record<number, boolean>>({});
  const [autoScroll, setAutoScroll] = useState(true);
  const [composerFocused, setComposerFocused] = useState(false);
  const [hasConversationStarted, setHasConversationStarted] = useState(false);
  const [exampleReady, setExampleReady] = useState(false);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const messageNodesRef = useRef<Map<string, HTMLLIElement>>(new Map());
  const activeStreamRef = useRef<AbortController | null>(null);
  const introTimerRef = useRef<number | null>(null);
  const activeRequestRef = useRef(0);
  const completedAssistantIdRef = useRef<string | null>(null);
  const wasLoadingRef = useRef(false);
  const tokenCountRef = useRef(0);
  const firstTokenAtRef = useRef<number | null>(null);
  const lastTokenAtRef = useRef<number | null>(null);
  const prefersReducedMotion = usePrefersReducedMotion();
  const hasUserTyped = input.trim().length > 0;
  const canAnimateExamples = !composerFocused && !hasUserTyped && !loading && !hasConversationStarted;
  const { text: animatedExampleText, fullPhrase: currentExamplePhrase, phase: examplePhase, next: nextExample } = useTypewriter({
    phrases: EXAMPLE_PROMPTS,
    enabled: exampleReady,
    holdMs: 2600,
    reducedMotion: prefersReducedMotion
  });

  const clearIntroTimer = useCallback(() => {
    if (introTimerRef.current !== null) {
      window.clearTimeout(introTimerRef.current);
      introTimerRef.current = null;
    }
  }, []);

  const resizeComposer = useCallback((element?: HTMLTextAreaElement | null) => {
    const el = element ?? composerRef.current;
    if (!el) return;

    el.style.height = "auto";
    const maxHeight = Math.max(
      COMPOSER_MIN_HEIGHT_PX,
      Math.floor(window.innerHeight * COMPOSER_MAX_VIEWPORT_FRACTION)
    );
    const contentHeight = el.scrollHeight;
    el.style.height = `${Math.min(Math.max(contentHeight, COMPOSER_MIN_HEIGHT_PX), maxHeight)}px`;
    el.style.overflowY = contentHeight > maxHeight ? "auto" : "hidden";
  }, []);

  useEffect(() => {
    resizeComposer();
  }, [input, resizeComposer]);

  useEffect(() => {
    const handleViewportResize = () => resizeComposer();
    window.addEventListener("resize", handleViewportResize);
    return () => window.removeEventListener("resize", handleViewportResize);
  }, [resizeComposer]);

  useEffect(() => {
    if (!canAnimateExamples) {
      setExampleReady(false);
      return;
    }
    const timer = window.setTimeout(() => setExampleReady(true), 450);
    return () => window.clearTimeout(timer);
  }, [canAnimateExamples]);

  useEffect(() => {
    return () => {
      activeStreamRef.current?.abort();
      clearIntroTimer();
    };
  }, [clearIntroTimer]);

  useEffect(() => {
    const introId = introMessageIdRef.current;

    if (prefersReducedMotion) {
      setIntroStreamingId(null);
      setMessages((prev) =>
        prev.map((item) => (item.id === introId ? { ...item, content: INTRO_MESSAGE } : item))
      );
      return;
    }

    setIntroStreamingId(introId);

    let nextLength = 0;
    const streamIntro = () => {
      nextLength += 1;
      setMessages((prev) =>
        prev.map((item) => (
          item.id === introId
            ? { ...item, content: INTRO_MESSAGE.slice(0, nextLength) }
            : item
        ))
      );

      if (nextLength >= INTRO_MESSAGE.length) {
        setIntroStreamingId((current) => (current === introId ? null : current));
        introTimerRef.current = null;
        return;
      }

      introTimerRef.current = window.setTimeout(streamIntro, INTRO_STREAM_DELAY_MS);
    };

    introTimerRef.current = window.setTimeout(streamIntro, INTRO_INITIAL_DELAY_MS);
    return clearIntroTimer;
  }, [prefersReducedMotion]);

  useEffect(() => {
    if (rateLimitUntilMs === null) return;

    const syncCooldown = () => {
      const now = Date.now();
      setRateLimitTickMs(now);
      if (now >= rateLimitUntilMs) {
        setRateLimitUntilMs(null);
      }
    };

    syncCooldown();
    const timer = window.setInterval(syncCooldown, 250);
    return () => window.clearInterval(timer);
  }, [rateLimitUntilMs]);

  useEffect(() => {
    if (mode === "embedded" && window.matchMedia("(max-width: 767px)").matches) {
      return;
    }

    const timer = window.setTimeout(() => {
      const el = composerRef.current;
      if (!el) return;
      if (document.activeElement === el) return;
      try {
        el.focus({ preventScroll: true });
      } catch {
        el.focus();
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [mode]);

  useEffect(() => {
    const el = scrollerRef.current;
    const isStreaming = loading || introStreamingId !== null;
    if (!el || !autoScroll || !isStreaming) return;
    const raf = requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight;
    });
    return () => cancelAnimationFrame(raf);
  }, [messages, loading, introStreamingId, autoScroll]);

  useEffect(() => {
    const justFinished = wasLoadingRef.current && !loading;
    wasLoadingRef.current = loading;
    if (!justFinished || !autoScroll) return;

    const completedId = completedAssistantIdRef.current;
    const scroller = scrollerRef.current;
    const messageNode = completedId ? messageNodesRef.current.get(completedId) : null;
    if (!scroller || !messageNode) return;

    const raf = requestAnimationFrame(() => {
      const scrollerRect = scroller.getBoundingClientRect();
      const messageRect = messageNode.getBoundingClientRect();
      const topInset = 12;
      const messageTopIsVisible =
        messageRect.top >= scrollerRect.top + topInset &&
        messageRect.top <= scrollerRect.bottom - topInset;

      if (!messageTopIsVisible) {
        scroller.scrollTop = Math.max(
          0,
          scroller.scrollTop + messageRect.top - scrollerRect.top - topInset
        );
      }
    });

    return () => cancelAnimationFrame(raf);
  }, [loading, autoScroll]);

  function onScroll() {
    const el = scrollerRef.current;
    if (!el) return;
    const threshold = 80;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    setAutoScroll(distance <= threshold);
  }

  const rateLimitRemainingSeconds =
    rateLimitUntilMs === null ? 0 : Math.max(0, Math.ceil((rateLimitUntilMs - rateLimitTickMs) / 1000));
  const rateLimitActive = rateLimitRemainingSeconds > 0;

  const startRateLimitCooldown = (retryAfterSeconds?: number) => {
    if (!retryAfterSeconds || retryAfterSeconds <= 0) return;
    const now = Date.now();
    const expiresAt = now + (retryAfterSeconds * 1000);
    setRateLimitTickMs(now);
    setRateLimitUntilMs((current) => {
      if (current !== null && current > expiresAt) {
        return current;
      }
      return expiresAt;
    });
  };

  const localApiOriginHint =
    process.env.NODE_ENV === "production" ? null : "http://127.0.0.1:8000";

  const normalizeFallbackError = (error: unknown): string => {
    if (error instanceof HttpStatusError) {
      return error.message;
    }
    if (error instanceof TypeError) {
      if (localApiOriginHint) {
        return `Unable to reach the chat backend at ${localApiOriginHint}. Start the local API and try again.`;
      }
      return "Unable to reach the chat backend.";
    }
    return error instanceof Error ? error.message : "Unknown chat error";
  };

  async function sendMessage(overrideMessage?: string) {
    const message = (overrideMessage ?? input).trim();
    if (!message || loading || rateLimitActive) return;

    if (activeStreamRef.current) {
      activeStreamRef.current.abort();
    }
    const controller = new AbortController();
    activeStreamRef.current = controller;
    const requestId = activeRequestRef.current + 1;
    activeRequestRef.current = requestId;

    const userId = makeMessageId();
    const assistantId = makeMessageId();
    const existingMessages = messages;
    const nextMessages: Message[] = [
        ...existingMessages,
        { id: userId, role: "user", content: message },
        { id: assistantId, role: "assistant", content: "" }
    ];
    setMessages(nextMessages);
    setInput("");
    setHasConversationStarted(true);
    setAutoScroll(true);
    setLoading(true);
    setActiveAssistantId(assistantId);
    tokenCountRef.current = 0;
    firstTokenAtRef.current = null;
    lastTokenAtRef.current = null;

    const history = [...existingMessages, { id: userId, role: "user" as const, content: message }]
      .slice(-(HISTORY_TURNS * 2))
      .filter((item) => item.kind !== "intro")
      .map((item) => ({ role: item.role, content: item.content }))
      .filter((item) => item.role === "user" || item.role === "assistant");

    const applyToAssistant = (updater: (message: Message) => Message) => {
      setMessages((prev) =>
        prev.map((item) => (item.id === assistantId ? updater(item) : item))
      );
    };

    const parseFrame = (frame: string): { eventName: string; data: Record<string, unknown> } | null => {
      const lines = frame.split(/\r?\n/);
      let eventName = "message";
      const dataLines: string[] = [];

      for (const line of lines) {
        if (line.startsWith("event:")) {
          eventName = line.slice("event:".length).trim();
        } else if (line.startsWith("data:")) {
          dataLines.push(line.slice("data:".length).trim());
        }
      }

      if (dataLines.length === 0) return null;
      const dataRaw = dataLines.join("\n");
      try {
        return { eventName, data: JSON.parse(dataRaw) as Record<string, unknown> };
      } catch {
        return { eventName, data: { text: dataRaw } };
      }
    };

    const runStreaming = async () => {
      let queuedDeltas: string[] = [];
      let flushTimer: number | null = null;
      let pacingDelayMs = 65;
      let lastArrivalTs: number | null = null;
      let arrivalEmaMs: number | null = null;
      let streamedRaw = "";
      let pendingSources: Source[] | undefined;

      const clearFlushTimer = () => {
        if (flushTimer !== null) {
          window.clearTimeout(flushTimer);
          flushTimer = null;
        }
      };

      const appendDelta = (delta: string) => {
        streamedRaw += delta;
        const displayContent = stripStreamingAnswerPrefix(streamedRaw);
        applyToAssistant((item) => ({ ...item, content: displayContent }));
      };

      const flushAllQueued = () => {
        if (!queuedDeltas.length) return;
        const merged = queuedDeltas.join("");
        queuedDeltas = [];
        appendDelta(merged);
      };

      const scheduleFlush = () => {
        if (flushTimer !== null || queuedDeltas.length === 0) return;
        flushTimer = window.setTimeout(() => {
          flushTimer = null;
          if (activeRequestRef.current !== requestId) return;
          const next = queuedDeltas.shift();
          if (next) {
            appendDelta(next);
          }
          if (queuedDeltas.length > 0) {
            scheduleFlush();
          }
        }, pacingDelayMs);
      };

      const response = await fetch(apiUrl("/api/chat/stream"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "text/event-stream",
          "Cache-Control": "no-cache"
        },
        body: JSON.stringify({ message, history }),
        signal: controller.signal
      });

      if (!response.ok || !response.body) {
        throw await toHttpStatusError(response, "Streaming chat request failed");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let doneSeen = false;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        buffer = buffer.replace(/\r\n/g, "\n");
        let boundary = buffer.indexOf("\n\n");
        while (boundary >= 0) {
          const frame = buffer.slice(0, boundary).trim();
          buffer = buffer.slice(boundary + 2);
          boundary = buffer.indexOf("\n\n");

          if (!frame) continue;
          const parsed = parseFrame(frame);
          if (!parsed) continue;
          if (activeRequestRef.current !== requestId) continue;

          const { eventName, data } = parsed;
          if (eventName === "meta") {
            continue;
          }
          if (eventName === "token") {
            const delta = typeof data.delta === "string" ? data.delta : "";
            if (delta) {
              const now = performance.now();
              if (lastArrivalTs !== null) {
                const arrivalDelta = Math.max(0, now - lastArrivalTs);
                arrivalEmaMs =
                  arrivalEmaMs === null ? arrivalDelta : (arrivalEmaMs * 0.7) + (arrivalDelta * 0.3);
                pacingDelayMs = Math.min(
                  STREAM_RENDER_MAX_DELAY_MS,
                  Math.max(STREAM_RENDER_MIN_DELAY_MS, arrivalEmaMs * STREAM_RENDER_SLOWDOWN_MULTIPLIER)
                );
              }
              lastArrivalTs = now;
              tokenCountRef.current += 1;
              if (firstTokenAtRef.current === null) {
                firstTokenAtRef.current = now;
              }
              const deltaMs = lastTokenAtRef.current === null ? 0 : now - lastTokenAtRef.current;
              lastTokenAtRef.current = now;
              if (STREAM_DEBUG) {
                console.debug(`[chat-stream] token=${tokenCountRef.current} dt_ms=${deltaMs.toFixed(1)}`);
              }
              queuedDeltas.push(delta);
              scheduleFlush();
            }
            continue;
          }
          if (eventName === "replace") {
            const text = typeof data.text === "string" ? data.text : "";
            clearFlushTimer();
            queuedDeltas = [];
            streamedRaw = text;
            applyToAssistant((item) => ({ ...item, content: text }));
            continue;
          }
          if (eventName === "sources") {
            pendingSources = Array.isArray(data.sources) ? (data.sources as Source[]) : [];
            continue;
          }
          if (eventName === "done") {
            const finalText = typeof data.final_text === "string" ? data.final_text : "";
            const usedFallback = data.used_fallback === true;
            clearFlushTimer();
            flushAllQueued();
            applyToAssistant((item) => ({
              ...item,
              content: finalText || item.content,
              sources: usedFallback ? [] : (pendingSources ?? item.sources)
            }));
            if (STREAM_DEBUG) {
              console.debug(
                `[chat-stream] done token_count=${tokenCountRef.current} first_token_ms=${
                  firstTokenAtRef.current === null ? "n/a" : firstTokenAtRef.current.toFixed(1)
                }`
              );
            }
            doneSeen = true;
            continue;
          }
          if (eventName === "error") {
            const detail = typeof data.detail === "string" ? data.detail : "Streaming error";
            throw new Error(detail);
          }
        }
      }

      const tailFrame = buffer.trim();
      if (tailFrame) {
        const parsed = parseFrame(tailFrame);
        if (parsed && activeRequestRef.current === requestId) {
          const { eventName, data } = parsed;
          if (eventName === "done") {
            const finalText = typeof data.final_text === "string" ? data.final_text : "";
            const usedFallback = data.used_fallback === true;
            clearFlushTimer();
            flushAllQueued();
            applyToAssistant((item) => ({
              ...item,
              content: finalText || item.content,
              sources: usedFallback ? [] : (pendingSources ?? item.sources)
            }));
            doneSeen = true;
          }
        }
      }

      clearFlushTimer();
      flushAllQueued();

      if (!doneSeen) {
        throw new Error("Stream ended before completion");
      }
    };

    try {
      if (STREAMING_ENABLED) {
        await runStreaming();
      } else {
        throw new Error("Streaming disabled");
      }
    } catch (streamError) {
      if (controller.signal.aborted || activeRequestRef.current !== requestId) {
        return;
      }

      if (streamError instanceof HttpStatusError && streamError.status === 429) {
        startRateLimitCooldown(streamError.retryAfterSeconds);
        applyToAssistant((item) => ({ ...item, content: `Error: ${streamError.message}` }));
        return;
      }

      try {
        const response = await fetch(apiUrl("/api/chat"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message, history }),
          signal: controller.signal
        });

        if (!response.ok) {
          throw await toHttpStatusError(response, "Chat request failed");
        }

        const data = (await response.json()) as ChatResponse;

        applyToAssistant((item) => ({
          ...item,
          content: data.answer,
          sources: data.used_fallback ? [] : data.sources
        }));
      } catch (fallbackError) {
        if (controller.signal.aborted || activeRequestRef.current !== requestId) {
          return;
        }
        const detail = normalizeFallbackError(fallbackError);
        if (fallbackError instanceof HttpStatusError && fallbackError.status === 429) {
          startRateLimitCooldown(fallbackError.retryAfterSeconds);
        }
        applyToAssistant((item) => ({ ...item, content: `Error: ${detail}` }));
      }
    } finally {
      if (activeRequestRef.current === requestId) {
        completedAssistantIdRef.current = assistantId;
        setLoading(false);
        setActiveAssistantId(null);
        if (activeStreamRef.current === controller) {
          activeStreamRef.current = null;
        }
      }
    }
  }

  async function onExampleSelect(phrase: string) {
    const normalizedPhrase = phrase.trim();
    if (!normalizedPhrase || loading || rateLimitActive) return;
    setInput(normalizedPhrase);
    nextExample();
    await sendMessage(normalizedPhrase);
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    await sendMessage();
  }

  function onComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendMessage();
    }
  }

  const assistantCount = useMemo(
    () => messages.filter((msg) => msg.role === "assistant" && msg.kind !== "intro").length,
    [messages]
  );

  const isEmbedded = mode === "embedded";
  const composerDisabled = loading || rateLimitActive;
  const composerPlaceholder = rateLimitActive
    ? `Rate limited. Try again in ${rateLimitRemainingSeconds}s.`
    : "Ask me about myself ...";
  const formClassName =
    "shrink-0 border-t border-[var(--imessage-frame-border)] bg-[var(--chat-composer-bg)]";
  const conversationLayoutClass = isEmbedded
    ? "flex h-[calc(100svh-2rem)] min-h-[520px] max-h-[780px] flex-col overflow-hidden rounded-[1.5rem] border border-[var(--imessage-frame-border)] bg-[var(--chat-window-bg)] shadow-soft md:h-[46dvh] md:min-h-[360px] md:max-h-[500px]"
    : "flex h-[74dvh] min-h-[540px] flex-col overflow-hidden rounded-[1.5rem] border border-[var(--imessage-frame-border)] bg-[var(--chat-window-bg)]";
  const sectionClassName = isEmbedded
    ? "relative"
    : "relative rounded-card border-[0.25px] border-border bg-surface p-4 shadow-soft md:p-6";
  const scrollerClassName = "min-h-0 flex-1 overflow-y-auto bg-[var(--chat-window-bg)] p-3 sm:p-4";
  const textareaClassName =
    "chat-composer-input min-h-[48px] max-h-[34vh] w-full flex-1 resize-none overflow-y-hidden border-0 bg-transparent px-3 py-2 text-[0.94rem] leading-6 text-text outline-none placeholder:text-muted/80 disabled:cursor-not-allowed disabled:opacity-70 sm:min-h-[52px] sm:px-4 sm:py-2.5 sm:text-base sm:leading-7";
  const composerFooterClassName =
    "flex min-h-[2rem] flex-col gap-1 px-3 pb-2 pt-1.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-2 sm:px-4 sm:pb-3 sm:pt-2";

  return (
    <section className={sectionClassName}>
      {!isEmbedded ? (
        <header className="mb-4">
          <h1 className="text-3xl font-semibold tracking-tight text-text">
            Chat with <DaividLabel className="font-semibold" />
          </h1>
          <p className="mt-2 text-sm text-muted">
            Answers are grounded in indexed notes and include citations.
          </p>
        </header>
      ) : null}

      <div className={conversationLayoutClass}>
        <div
          ref={scrollerRef}
          onScroll={onScroll}
          className={scrollerClassName}
        >
          {messages.length === 0 ? null : (
            <ul className="space-y-4 sm:space-y-5">
              {messages.map((message, index) => {
                const isAssistant = message.role === "assistant";
                const isError = isAssistant && message.content.startsWith("Error:");
                const showSources = Boolean(message.sources?.length);
                const expanded = expandedSources[index] ?? false;
                const isStreamingMessage =
                  (loading && activeAssistantId === message.id) || introStreamingId === message.id;
                const messageRowClass = isAssistant ? "max-w-[88%] sm:max-w-[82%]" : "ml-auto w-fit max-w-[85%]";
                const messageLabel = isAssistant ? (
                  <p className="mb-1 ml-2.5 text-sm font-semibold uppercase tracking-[0.1em] text-muted md:mb-1.5 md:ml-3 md:text-lg">
                    <DaividLabel />
                  </p>
                ) : null;

                const messageTone = isAssistant
                  ? isError
                    ? "chat-bubble chat-bubble-error w-fit max-w-full px-3 py-2 text-text sm:px-4 sm:py-2.5"
                    : "chat-bubble chat-bubble-assistant w-fit max-w-full px-3 py-2 sm:px-4 sm:py-2.5"
                  : "chat-bubble chat-bubble-user ml-auto w-fit max-w-full px-3 py-2 sm:px-4 sm:py-2.5";

                return (
                  <li
                    key={message.id}
                    ref={(node) => {
                      if (node) {
                        messageNodesRef.current.set(message.id, node);
                      } else {
                        messageNodesRef.current.delete(message.id);
                      }
                    }}
                    className={messageRowClass}
                  >
                    <div className={isAssistant ? "flex items-end gap-2 sm:gap-3" : undefined}>
                      {isAssistant ? (
                        <div className="mb-0.5 h-8 w-8 shrink-0 overflow-hidden rounded-full border border-accent/45 bg-surface-2 shadow-soft sm:h-9 sm:w-9">
                          <Image
                            src={ASSISTANT_AVATAR_SRC}
                            alt="Headshot of David McQueston Johnson"
                            width={72}
                            height={72}
                            className="h-full w-full object-cover"
                          />
                        </div>
                      ) : null}

                      <div className={isAssistant ? "min-w-0 flex-1" : undefined}>
                        {messageLabel}
                        <div className={messageTone}>
                          <p className="whitespace-pre-wrap text-[0.94rem] leading-7 sm:text-base sm:leading-8">
                            {renderMessageContent(message.content)}
                            {isStreamingMessage ? <span className="ml-1 animate-pulse text-muted">▍</span> : null}
                          </p>

                          {showSources ? (
                            <section className="mt-3 border-t border-[color:var(--bubble-assistant-border)] pt-2">
                              <button
                                type="button"
                                className="text-xs font-semibold uppercase tracking-wide text-muted transition hover:text-text"
                                onClick={() => setExpandedSources((prev) => ({ ...prev, [index]: !expanded }))}
                              >
                                {expanded ? "Hide Sources" : `Show Sources (${message.sources?.length || 0})`}
                              </button>
                              {expanded ? (
                                <ul className="mt-2 divide-y divide-[color:var(--bubble-assistant-border)] text-xs text-muted">
                                  {message.sources?.map((source) => (
                                    <li
                                      id={`source-${index}-${source.label}`}
                                      key={`${index}-${source.label}`}
                                      className="py-3 first:pt-1 last:pb-0"
                                    >
                                      <p className="font-semibold text-text">
                                        [{source.label}] {source.path}
                                      </p>
                                      <p className="mt-1">{source.section}</p>
                                      <p className="mt-1">{source.chunk_id} | score={source.score.toFixed(3)}</p>
                                      <p className="mt-2 font-mono text-[11px] leading-5 text-text/90">
                                        {source.snippet}
                                      </p>
                                    </li>
                                  ))}
                                </ul>
                              ) : null}
                            </section>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <form onSubmit={onSubmit} className={formClassName}>
          <div className="px-3 pt-2 sm:px-4 sm:pt-3">
            <label htmlFor="chat-input" className="sr-only">
              Message
            </label>
            <div className="chat-composer-input-shell flex">
              <textarea
                id="chat-input"
                ref={composerRef}
                disabled={composerDisabled}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onInput={(event) => resizeComposer(event.currentTarget)}
                onKeyDown={onComposerKeyDown}
                onFocus={() => setComposerFocused(true)}
                onBlur={() => setComposerFocused(false)}
                rows={1}
                className={textareaClassName}
                placeholder={composerPlaceholder}
              />
            </div>
          </div>
          <div className={composerFooterClassName}>
            <div className="min-w-0">
              {!hasConversationStarted ? (
                <ExamplePrompt
                  visibleText={animatedExampleText}
                  fullPhrase={currentExamplePhrase}
                  isAnimating={exampleReady && examplePhase !== "idle"}
                  disabled={composerDisabled}
                  className="mt-0"
                  onSelect={onExampleSelect}
                />
              ) : null}
            </div>
            <p className="shrink-0 text-right text-xs leading-5 text-muted md:text-sm">
              AI may be inaccurate. Verify with cited sources.
            </p>
          </div>
          {rateLimitActive ? (
            <p className="px-4 pb-3 text-xs text-muted">
              Rate limited. Try again in {rateLimitRemainingSeconds} second{rateLimitRemainingSeconds === 1 ? "" : "s"}.
            </p>
          ) : null}
        </form>
      </div>

      {!isEmbedded ? (
        <p className="mt-3 text-xs text-muted">
          <DaividLabel /> replies in this session: {assistantCount}
        </p>
      ) : null}
    </section>
  );
}

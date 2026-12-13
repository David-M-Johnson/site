type ExamplePromptProps = {
  visibleText: string;
  fullPhrase: string;
  isAnimating: boolean;
  disabled?: boolean;
  className?: string;
  onSelect: (phrase: string) => void;
};

export function ExamplePrompt({
  visibleText,
  fullPhrase,
  isAnimating,
  disabled = false,
  className = "mt-2",
  onSelect
}: ExamplePromptProps) {
  const label = fullPhrase || visibleText;
  if (!label) return null;

  const preview = isAnimating ? visibleText : (visibleText || fullPhrase);
  const displayText = preview.length > 0 ? preview : "\u00a0";
  const showClosingQuote = preview.length > 0 && preview.length >= label.length;

  return (
    <p className={`min-h-[2.75rem] text-xs leading-5 text-muted md:text-sm ${className}`}>
      Ask a question like{" "}
      <button
        type="button"
        disabled={disabled}
        onClick={() => onSelect(label)}
        className="inline-flex min-h-11 items-center gap-1 rounded px-1 font-semibold text-accent-ink underline decoration-accent/70 underline-offset-4 transition hover:text-text focus-visible:ring-2 focus-visible:ring-accent/30 disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-0"
        aria-label={`Ask example question: ${label}`}
      >
        <span>
          &ldquo;{displayText}
          {isAnimating ? <span className="caret-blink text-muted">|</span> : null}
          {showClosingQuote ? "\u201d" : null}
        </span>
      </button>
    </p>
  );
}

import type { ReactNode } from "react";

type PageIntroProps = {
  note?: string;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  align?: "left" | "center";
  className?: string;
  titleClassName?: string;
  descriptionClassName?: string;
  children?: ReactNode;
};

export function PageIntro({
  note,
  title,
  description,
  action,
  align = "left",
  className = "",
  titleClassName = "",
  descriptionClassName = "",
  children
}: PageIntroProps) {
  const centered = align === "center";

  return (
    <header className={`page-intro ${centered ? "page-intro-center" : ""} ${className}`.trim()}>
      {note || action ? (
        <div className={`page-intro-top ${centered ? "page-intro-top-center" : ""}`}>
          {note ? <p className="field-note-label">{note}</p> : <span />}
          {action ? <div className="page-intro-action">{action}</div> : null}
        </div>
      ) : null}

      <div className={centered ? "mx-auto max-w-4xl" : ""}>
        <div className={`page-intro-title ${titleClassName}`.trim()}>{title}</div>
        {description ? (
          <div className={`page-intro-deck ${descriptionClassName}`.trim()}>{description}</div>
        ) : null}
      </div>

      {children ? <div className="page-intro-extra">{children}</div> : null}
    </header>
  );
}

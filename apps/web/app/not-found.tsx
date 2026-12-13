import Link from "next/link";

export default function NotFoundPage() {
  return (
    <div className="mx-auto max-w-3xl rounded-card border border-border bg-surface p-8 text-center shadow-soft">
      <h1 className="text-2xl font-semibold text-text">Page not found</h1>
      <p className="mt-2 text-sm text-muted">This page is not published in the public corpus.</p>
      <Link
        href="/"
        className="mt-4 inline-block rounded-lg border border-accent bg-accent/45 px-4 py-2 text-sm font-semibold text-text transition hover:bg-accent/62"
      >
        Go Home
      </Link>
    </div>
  );
}
